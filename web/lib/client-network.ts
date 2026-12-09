import { isIP } from "node:net";

export function clientNetwork(address: string) {
  const version = isIP(address);
  if (version === 4) return address;
  if (version !== 6 || address.includes("%")) return "unknown";

  const ip = new URL("http://[" + address + "]").hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(ip);
  if (mapped) {
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  const [head, tail = ""] = ip.split("::");
  const first = head ? head.split(":") : [];
  const last = tail ? tail.split(":") : [];
  return [...first, ...Array<string>(8 - first.length - last.length).fill("0"), ...last]
    .slice(0, 4).join(":") + "::/64";
}
