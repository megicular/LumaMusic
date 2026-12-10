using System.Diagnostics;
using System.Text.Json;

if (args.Length < 3) {
    Console.WriteLine("Usage: LumaAutoMixExample <sidecar.exe> <outgoing audio> <incoming audio>");
    return;
}
using var process = Process.Start(new ProcessStartInfo(args[0]) { RedirectStandardInput=true, RedirectStandardOutput=true, RedirectStandardError=true, UseShellExecute=false })!;
long id=0;
async Task<JsonElement> Call(string method, object? parameters=null) {
    var request=JsonSerializer.Serialize(new {jsonrpc="2.0",id=++id,method,@params=parameters??new {}});
    await process.StandardInput.WriteLineAsync(request);await process.StandardInput.FlushAsync();
    return JsonDocument.Parse((await process.StandardOutput.ReadLineAsync())!).RootElement.Clone();
}
var roots=new[]{Path.GetDirectoryName(Path.GetFullPath(args[1]))!,Path.GetDirectoryName(Path.GetFullPath(args[2]))!};
var settingsFile=Path.Combine(AppContext.BaseDirectory,"luma-automix-settings.json");JsonElement? localConfig=null;long revision=0;
if(File.Exists(settingsFile)){using var saved=JsonDocument.Parse(await File.ReadAllTextAsync(settingsFile));var root=saved.RootElement;if(root.TryGetProperty("values",out var values))localConfig=values.Clone();else localConfig=root.Clone();if(root.TryGetProperty("revision",out var storedRevision))revision=storedRevision.GetInt64();}
Console.WriteLine(await Call("engine.hello",new {protocolVersion=1,clientId="csharp-example",allowedRoots=roots,config=localConfig,configRevision=revision}));
var configResponse=await Call("config.get");var configRecord=configResponse.GetProperty("result").Clone();await File.WriteAllTextAsync(settingsFile,JsonSerializer.Serialize(configRecord,new JsonSerializerOptions{WriteIndented=true}));Console.WriteLine(configResponse);
var outgoing=new {id="outgoing",filePath=Path.GetFullPath(args[1]),duration=180};
var incoming=new {id="incoming",filePath=Path.GetFullPath(args[2]),duration=180};
Console.WriteLine(await Call("transition.prepare",new {requestId="example-transition",outgoing,incoming,dsdMode="shared"}));
await Call("engine.shutdown");
