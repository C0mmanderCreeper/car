import { HostSession } from "@/components/host/HostSession";

export default function HostPage({
  params,
  searchParams,
}: {
  params: { sessionId: string };
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  // The join code is passed through from the editor's "Start session" action
  // so the host can show it in the lobby without an extra round trip.
  const code = typeof searchParams.code === "string" ? searchParams.code : null;
  return <HostSession sessionId={params.sessionId} code={code} />;
}
