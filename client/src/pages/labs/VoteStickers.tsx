import { Link } from "react-router-dom";
import { stickerSrc } from "../../lib/stickers";
import { Card } from "../../ui/Card";
import { EmptyState } from "../../ui/EmptyState";
import { Screen } from "../../ui/Screen";
import { Skeleton, SkeletonScreen } from "../../ui/Skeleton";
import { useVoteStickers } from "../../ui/useVoteSticker";
import { Stamp } from "lucide-react";

const when = (iso: string): string =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** Labs > Voting stickers: one sticker for each main ballot or tiebreaker you submitted, with when you did it. */
export default function VoteStickers() {
  const { rows, past, loading } = useVoteStickers();
  // Every sticker in one list, newest first: this season's ballots and past seasons alike.
  const all = [
    ...rows.map((r) => ({
      key: r.ballot.id,
      name: r.ballot.name,
      at: r.at,
      sticker: r.sticker,
      sort: new Date(r.at ?? r.ballot.opens_at).getTime(),
    })),
    ...past.map((r) => ({
      key: `past:${r.label}`,
      name: r.label,
      at: r.at as string | null,
      sticker: r.sticker,
      sort: r.at ? new Date(r.at).getTime() : 0,
    })),
  ].sort((a, b) => b.sort - a.sort);
  return (
    <Screen title="Voting stickers" back={{ to: "/app/profile", label: "You" }}>
      <div className="mx-auto max-w-xl space-y-4">
        {loading ? (
          <SkeletonScreen label="Loading your stickers">
            <Skeleton shape="card" height="200px" />
          </SkeletonScreen>
        ) : all.length === 0 ? (
          <EmptyState
            icon={Stamp}
            title="No stickers yet"
            body="Vote on a ballot to earn one."
            action={
              <Link
                to="/app/ballots"
                className="text-callout font-bold underline"
              >
                See ballots
              </Link>
            }
          />
        ) : (
          <Card>
            <ul className="grid list-none grid-cols-2 gap-5 p-0">
              {all.map((r) => (
                <li key={r.key} className="text-center">
                  <img
                    src={stickerSrc(r.sticker)}
                    alt=""
                    width={96}
                    height={96}
                    className="mx-auto size-24"
                  />
                  <p className="mt-2 text-callout font-bold leading-tight">
                    {r.name}
                  </p>
                  <p className="text-footnote text-label-2">
                    {r.at ? when(r.at) : r.key.startsWith("past:") ? "Date unknown" : "Voted"}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <p className="text-footnote text-label-2">
          The newest sticker sits on the logo until the next ballot opens or the
          season ends.
        </p>
      </div>
    </Screen>
  );
}
