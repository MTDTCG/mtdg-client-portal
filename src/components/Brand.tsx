export default function Brand({ href = "/admin" }: { href?: string }) {
  return (
    <a className="brand" href={href}>
      <img src="/logo-white.svg" alt="" width={34} height={29} />
      Mind the DTC Gap
    </a>
  );
}
