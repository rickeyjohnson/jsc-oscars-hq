export type PatchNote = { version: string; date: string; title: string; changes: string[] }

/** Newest first. Add an entry here whenever something ships; the newest one is the app's version. */
export const PATCH_NOTES: readonly PatchNote[] = [
    {
        version: "1.10.0",
        date: "Dec 5, 2026",
        title: "Live ceremony",
        changes: [
            "Live voting at the ceremony: when a category opens, Home shows it and you vote on your phone. One vote each, no changes, and you can't vote for yourself or your own group. Results stay hidden until the winner is shown.",
            "The committee runs it from a live screen: bars climb as votes come in, then the winner pops up with confetti. Winners can be added to results and stats afterwards.",
            "After the Oscars, Home says the Oscars are over, drops the date and countdown, and rains confetti each time you open it.",
            "Stats and trophies now keep every released season, not just the newest. A trophy for a win in this app is named after its category, like Best Dressed or Best Duo (with Sam).",
            "The envelope screen now covers the whole phone screen.",
            "Stats label this season Fall 26.",
        ],
    },
    {
        version: "1.9.0",
        date: "Dec 3, 2026",
        title: "Credits and the shop",
        changes: [
            "Credits mean something now. Higher or lower pays 1 credit for every 3 in a row, and a slot jackpot pays 2. Games pay up to 20 a day. Markets are still the way to get rich.",
            "The Shop (in You, under Labs): a Larry refill, an avatar ring, and a title next to your name.",
            "After the reveal: a victory lap, a hot take poll, an asterisk on a result, an acceptance speech ticket, and your own named award. Polls, footnotes, awards and typed titles are approved by the committee first, and a turned-down one is refunded.",
            "Extra vote and MYOC auto acceptance are tokens: buy one after the reveal, spend it from next season. An extra vote counts double in one category; auto acceptance skips the committee review for one idea.",
            "The Markets leaderboard now ranks lifetime market profit, so shopping never changes your place.",
            "Results are grouped by ballot, and the committee can export a stats CSV (wins, noms, win %) for each ballot.",
        ],
    },
    {
        version: "1.8.0",
        date: "Dec 1, 2026",
        title: "Shape sorter",
        changes: ["Shape sorter lab (in Labs): drag each block into the hole with its shape. The Assembly (Dakarai and Anthony) also gets its own corner next to the committee."],
    },
    {
        version: "1.7.0",
        date: "Dec 1, 2026",
        title: "Markets",
        changes: [
            "Markets (in You, under Labs): predict who wins a category with play credits. Everyone starts with 100. No real money.",
            "Pick a category from the open ballot and 3 of its nominees. Starting chances come from past win rates, then trading moves them, with a price chart per category.",
            "Buy any amount of credits' worth of a nominee, even part of a share, and sell back any time before the ceremony. Add a missing nominee from the category too.",
            "Over/unders: bet over or under on a nominee's vote share or votes, how many people vote in a category, or how many awards someone wins. Anyone can make a line.",
            "Trading unlocks after you submit your ballot and closes before the ceremony. Winnings are paid when the committee reveals results, and the leaderboard ranks everyone.",
        ],
    },
    {
        version: "1.6.0",
        date: "Nov 30, 2026",
        title: "Stickers and trophies",
        changes: [
            "Voting stickers: submit a ballot and you get a sticker, kept on a new Voting stickers page in You with the date and time you voted.",
            "The newest sticker sits on the top logo until the next ballot opens or the season ends.",
            "Your trophy shelf now has every award from past Oscars slides, and Copy my awards puts your list in a message-ready format.",
            "Claim an award (in Settings): add an award you won from the slides, including ones with no known winner, or type your own. The committee approves it, and it shows as pending until then.",
            "Voting stickers now include every past ballot, and a sticker also sits on the Home logo.",
        ],
    },
    {
        version: "1.5.0",
        date: "Nov 28, 2026",
        title: "Credit, groups and release polish",
        changes: [
            "Group nominees now show their members' faces, overlapping, instead of a head count.",
            "Credit the idea: a category built from a Make Your Own Categories idea shows \"Idea from ...\" on the vote card, and My stats lists the categories you inspired.",
            "Ballots that are published but not open yet stay hidden until their open time.",
            "Group categories keep the size you pick, and the category list shows \"Groups of N\".",
            "Importing categories: a comma now splits name from description, and quotes keep a comma inside a name.",
            "Results podium: group winners show their members' faces too.",
            "Home reminds you when a ballot you haven't finished closes within a day.",
            "Committee: Preview as member on a ballot, Save draft on every step of the builder, and results can be revealed with a tie left as a tie.",
        ],
    },
    {
        version: "1.4.0",
        date: "Nov 26, 2026",
        title: "Ask Larry",
        changes: [
            "Meet Larry, the app's assistant: tap Ask Larry to ask how things work, get stats and deadlines, or just josh around.",
            "Larry only sees what you can already see, and results stay sealed until the reveal.",
            "Each member gets a limited number of questions a day.",
        ],
    },
    {
        version: "1.3.0",
        date: "Nov 24, 2026",
        title: "Your seasons",
        changes: [
            "Wrapped: swipe through a recap of any past season.",
            "New Home widgets: Trophy case, Your career and Lab records (turn them on in Customize Home).",
            "Make Your Own Categories: My ideas now shows only your own ideas.",
            "The bottom button bar now spans the full width.",
        ],
    },
    {
        version: "1.2.0",
        date: "Nov 23, 2026",
        title: "Labs",
        changes: [
            "Higher or lower, with a count-up reveal and a share button for your streak.",
            "Slot machine with a shareable jackpot.",
            "Trophy shelf: your wins on display, with names for your awards. Only you see it.",
            "Balls now uses the same ball pit as the opening page.",
        ],
    },
    {
        version: "1.1.0",
        date: "Nov 22, 2026",
        title: "Ballots and feedback",
        changes: [
            "Draft ballots: your work is saved as you build, with a Drafts tab on Manage ballots.",
            "Practice ballots that don't count toward stats.",
            "Per-category group sizes (duos, trios and more).",
            "Feedback: report a bug or share an idea from Settings.",
            "Voting shows Saved, Saving or Not saved above Back and Next.",
        ],
    },
    {
        version: "1.0.0",
        date: "Nov 21, 2026",
        title: "Launch",
        changes: ["Voting, results, the leaderboard, My stats and Make Your Own Categories."],
    },
]

export const APP_VERSION = PATCH_NOTES[0].version
