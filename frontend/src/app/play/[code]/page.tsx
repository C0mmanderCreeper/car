import { Player } from "@/components/player/Player";

export default function PlayPage({ params }: { params: { code: string } }) {
  return <Player code={params.code} />;
}
