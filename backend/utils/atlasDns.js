import { execFileSync } from "node:child_process";
import { resolveSrv } from "node:dns/promises";

// Convert Atlas discovery records into a standard, TLS-enabled seed list.
export function atlasSeedUri(uri, records) {
  const { hostname } = new URL(uri);
  const domain = hostname.slice(hostname.indexOf("."));
  const hosts = records.servers.map(({ NameTarget, Port }) => {
    const name = NameTarget.toLowerCase().replace(/\.$/, "");
    if (!/^[a-z0-9.-]+$/.test(name) || !name.endsWith(domain) ||
        !Number.isInteger(Port) || Port < 1 || Port > 65535) {
      throw new Error("Invalid Atlas DNS record");
    }
    return name + ":" + Port;
  });
  if (!hosts.length) throw new Error("No Atlas servers found");

  const [base, query] = uri.split("?");
  const options = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(records.txt)) {
    if (["authSource", "replicaSet", "loadBalanced"].includes(key)) options.set(key, value);
  }
  for (const [key, value] of new URLSearchParams(query)) options.set(key, value);
  options.set("tls", "true");
  const start = base.lastIndexOf("@") + 1 || "mongodb+srv://".length;
  const path = base.slice(start + hostname.length);
  return "mongodb://" + base.slice("mongodb+srv://".length, start) + hosts.join(",") + (path || "/") + "?" + options;
}

export async function resolveAtlasUri(uri) {
  if (process.platform !== "win32" || !uri.startsWith("mongodb+srv://")) return uri;
  const { hostname } = new URL(uri);
  if (!/^[a-z0-9.-]+\.mongodb\.net$/i.test(hostname)) return uri;
  try {
    await resolveSrv("_mongodb._tcp." + hostname);
    return uri;
  } catch (error) {
    if (!["ECONNREFUSED", "ETIMEOUT", "ESERVFAIL"].includes(error.code)) throw error;
  }

  // Only the validated hostname is used by the Windows DNS commands.
  const script = `
    $ErrorActionPreference = 'Stop'
    $srv = Resolve-DnsName '_mongodb._tcp.${hostname}' -Type SRV -DnsOnly | Where-Object Type -eq 'SRV'
    $txt = Resolve-DnsName '${hostname}' -Type TXT -DnsOnly | Where-Object Type -eq 'TXT'
    @{servers=@($srv | Select-Object NameTarget,Port); txt=($txt.Strings -join '')} | ConvertTo-Json -Compress
  `;
  const result = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8", windowsHide: true, timeout: 12000, stdio: ["ignore", "pipe", "pipe"]
  });
  console.info("Using Windows DNS for Atlas discovery");
  return atlasSeedUri(uri, JSON.parse(result));
}
