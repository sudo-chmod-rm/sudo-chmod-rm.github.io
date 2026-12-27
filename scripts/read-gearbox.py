"""assets/gearbox/Final assembly.SLDASM -> mesh.json for build-guillotine.mjs. Usage: python scripts/read-gearbox.py mesh.json

The part files are on a teammate's computer and the assembly needs a newer SolidWorks than 2024, but it keeps a display
copy of every part. This reads that copy: zipped streams with nibble-swapped names, holding triangle strips in metres.
Only checked against this one file. The result is turned so x runs along the arm, y along the shafts and z up."""
import json, re, struct, sys, zlib

data = open('assets/gearbox/Final assembly.SLDASM', 'rb').read()
streams = {}
for m in re.finditer(re.escape(b'\x14\x00\x06\x00\x08\x00'), data):
    p = m.start()
    if p + 26 > len(data): continue
    _, packed, size, length = struct.unpack_from('<4I', data, p + 10)
    if length > 200 or packed > len(data): continue
    name = bytes(((c << 4) | (c >> 4)) & 255 for c in data[p + 26:p + 26 + length]).decode('latin1')
    try: raw = zlib.decompressobj(-15).decompress(data[p + 26 + length:p + 26 + length + packed])
    except zlib.error: continue
    if len(raw) > len(streams.get(name, b'')): streams[name] = raw

def strings(b):
    for m in re.finditer(b'\xff\xfe\xff(.)', b, re.S):
        end = m.end() + 2 * m.group(1)[0]
        yield end, b[m.end():end].decode('utf-16le', 'replace')

ARRAY, VECTORS = struct.pack('<3I', 4, 8, 2), struct.pack('<3I', 12, 100, 2)

def triangles(b, start, stop):
    out, p = [], start
    while (i := b.find(VECTORS, p, stop)) >= 0:
        n, = struct.unpack_from('<I', b, i + 12)
        normals = i + 16 + 12 * n
        if not n or b[normals:normals + 12] != VECTORS:
            p = i + 16
            continue
        count = next(c for c in range(1, 20000) if b[i - 4 * c - 16:i - 4 * c - 4] == ARRAY and struct.unpack_from('<I', b, i - 4 * c - 4)[0] == c)
        strips = struct.unpack_from(f'<{count}I', b, i - 4 * count)
        assert sum(strips) == n, 'strip lengths do not add up'
        v = [struct.unpack_from('<3f', b, i + 16 + 12 * k) for k in range(n)]
        w = [struct.unpack_from('<3f', b, normals + 16 + 12 * k) for k in range(n)]
        s = 0
        for length in strips:
            for k in range(s, s + length - 2):
                a, c, d = v[k:k + 3]
                e, f = [c[j] - a[j] for j in range(3)], [d[j] - a[j] for j in range(3)]
                x = (e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0])
                if not any(x): continue
                if sum(x[j] * (w[k][j] + w[k + 1][j] + w[k + 2][j]) for j in range(3)) < 0: c, d = d, c
                out += [round(q * 1000, 4) for q in a + c + d]
            s += length
        p = normals + 16 + 12 * n
    return out

# which stored mesh each placed part uses; repeats point back at the first one
directory, placed = streams['FaceTessellations/Directory'], []
for end, text in strings(directory):
    if '@' in text: placed.append((re.sub(r'-\d+@.*', '', text), directory[end + 20:end + 28], directory[end + 12:end + 20]))
parts, owner = {}, {}
for name, b in streams.items():
    if not re.search(r'FaceTessellations/\d', name): continue
    found = sorted((b.find(key), part, key) for part, key, _ in placed if key in b)
    for k, (start, part, key) in enumerate(found):
        parts[part] = triangles(b, start, found[k + 1][0] if k + 1 < len(found) else len(b))
        owner[key] = part

def rotation(v):
    r = v[:3], v[3:6], v[6:9]
    return all(abs(sum(a * b for a, b in zip(r[i], r[j])) - (i == j)) < 1e-6 for i in range(3) for j in range(i + 1))

info = streams['SwDocContentMgr/SwDocContentMgrInfo']
names, places, p = [s for s in strings(info) if s[1] in {q[0] for q in placed}], [], 0
while p < len(info) - 96:
    m = struct.unpack_from('<12d', info, p)
    if all(abs(q) < 1.0001 for q in m) and rotation(m):
        places.append(([s for end, s in names if end < p][-1], m))
        p += 96
    else: p += 1

solid = [q for q in placed if q[1] in owner or q[2] in owner]
assert [q[0] for q in solid] == [q[0] for q in places], 'positions and parts do not line up'
shaft = next(m for name, m in places if name == 'Shaft3')[:3]  # the shafts' direction, level in the file
side = [shaft[0], 0, shaft[2]]
if side[0] < 0: side = [-q for q in side]
frame = [[-side[2], 0, side[0]], side, [0, 1, 0]]  # x, y, z of the new frame in the file's axes
turn = lambda v: [sum(a * b for a, b in zip(axis, v)) for axis in frame]
det = sum(frame[0][i] * (frame[1][(i + 1) % 3] * frame[2][(i + 2) % 3] - frame[1][(i + 2) % 3] * frame[2][(i + 1) % 3]) for i in range(3))
if det < 0: frame[1] = [-q for q in frame[1]]
instances = [{'part': owner.get(q[1]) or owner[q[2]], 'm': [c for k in range(0, 12, 3) for c in turn(m[k:k + 3])]} for q, (_, m) in zip(solid, places)]
json.dump({'parts': parts, 'instances': instances}, open(sys.argv[1], 'w'))
print(len(parts), 'parts,', len(instances), 'placed')
