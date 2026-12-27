// Opens <folder>\guillotine.x_t in SolidWorks and writes <folder>\mesh.json for build-guillotine.mjs. Usage: export-solidworks.exe <folder>
using System; using System.IO; using System.Linq; using System.Collections.Generic; using System.Globalization; using System.Text.RegularExpressions; using SolidWorks.Interop.sldworks;
static class P {
  static string Mesh(Body2 body) {
    var points = ((object[])body.GetFaces()).SelectMany(x => (float[])((Face2)x).GetTessTriangles(true));
    return "[" + string.Join(",", points.Select(q => (q * 1000).ToString("0.####"))) + "]";
  }
  [STAThread] static void Main(string[] a) {
    System.Threading.Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
    var log = new StreamWriter(a[0] + "\\mesh.log") { AutoFlush = true };
    var sw = (ISldWorks)Activator.CreateInstance(Type.GetTypeFromProgID("SldWorks.Application"));
    log.WriteLine("pid " + sw.GetProcessID());
    try {
      int e = 0; var f = a[0] + "\\guillotine.x_t";
      var doc = (ModelDoc2)sw.LoadFile4(f, "r", sw.GetImportFileData(f), ref e);
      var parts = new Dictionary<string, string>(); var inst = new List<string>();
      if (doc is AssemblyDoc && doc.GetType() == 2) foreach (Component2 c in (object[])((AssemblyDoc)doc).GetComponents(false)) {
        object info; var bodies = c.GetBodies3(-1, out info) as object[];
        if (bodies == null) { log.WriteLine("no body: " + c.Name2); continue; }
        var name = Regex.Replace(c.Name2, "-\\d+$", "");
        var m = (double[])((MathTransform)c.Transform2).ArrayData;
        for (int i = 0; i < bodies.Length; i++) {
          var key = i == 0 ? name : name + " body " + i;
          if (!parts.ContainsKey(key)) parts[key] = Mesh((Body2)bodies[i]);
          inst.Add("{\"part\":\"" + key + "\",\"m\":[" + string.Join(",", m.Take(13).Select(x => x.ToString("R"))) + "]}");
        }
      }
      else foreach (Body2 body in (object[])((PartDoc)doc).GetBodies2(-1, false)) {
        parts[body.Name] = Mesh(body);
        inst.Add("{\"part\":\"" + body.Name + "\",\"m\":[1,0,0,0,1,0,0,0,1,0,0,0,1]}");
      }
      File.WriteAllText(a[0] + "\\mesh.json", "{\"parts\":{" + string.Join(",", parts.Select(p => "\"" + p.Key + "\":" + p.Value)) + "},\"instances\":[" + string.Join(",", inst) + "]}");
    } catch (Exception x) { log.WriteLine(x.ToString()); }
    finally { try { sw.CloseAllDocuments(true); sw.ExitApp(); } catch (Exception x) { log.WriteLine("exit: " + x.Message); } }
    log.WriteLine("done");
  }
}
