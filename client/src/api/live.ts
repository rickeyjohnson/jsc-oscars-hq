import { supabase } from "../supabaseClient"

export type LiveMode = "everyone" | "preset" | "group"
export type LiveWinner = { id: string; name: string }
export type LiveStateCategory = {
    id: string
    name: string
    mode: LiveMode
    group_size: number | null
    state: "voting" | "done"
    options: { id: string; name: string }[]
    my_vote: string | null
    voted: number
    total: number
    winners: LiveWinner[] | null
}
/** What a member sees. null = nothing is live. No tallies, no other categories. */
export type LiveState = { ballot: { id: string; name: string }; me: string | null; category: LiveStateCategory | null } | null

export type LiveAdminCategory = { id: string; position: number; name: string; mode: LiveMode; group_size: number | null; state: "waiting" | "voting" | "done"; winners: LiveWinner[] | null; options: string[] }
export type LiveAdmin = { id: string; name: string; status: "scheduled" | "live" | "closed"; start_mode: "ceremony" | "hand"; starts_at: string | null; /** Winners were added to results and stats. */ published: boolean; /** The season's results are released (needed before publishing). */ results_released: boolean; categories: LiveAdminCategory[] } | null

export type LiveScreen = {
    ballot: { name: string; status: "scheduled" | "live" | "closed"; starts_at: string | null } | null
    category?: { id: string; name: string; mode: LiveMode; group_size: number | null; state: "voting" | "done" } | null
    voted?: number
    total?: number
    nominees?: { id: string; name: string; count: number }[]
    winners?: LiveWinner[] | null
}

export type NewLiveCategory = { name: string; mode: LiveMode; group_size?: number; options?: string[] }

const FRIENDLY: [RegExp, string][] = [
    [/committee only/i, "Only the committee can do that."],
    [/already exists/i, "There's already a live ballot. Finish or discard it first."],
    [/another category is open/i, "Stop the open category first."],
    [/already opened/i, "That category was already opened."],
    [/stop the open category/i, "Stop the open category first."],
    [/not live/i, "That ballot isn't live."],
    [/not scheduled|only a scheduled/i, "That ballot has already started."],
    [/voting is closed/i, "Voting just closed."],
    [/already voted/i, "You already voted."],
    [/cannot vote for yourself/i, "You can't vote for yourself."],
    [/group you are in/i, "You can't vote for a group you're in."],
    [/pick exactly/i, "Pick the right number of people."],
    [/members only/i, "Only members can vote."],
    [/at least two options/i, "A preset category needs at least two options."],
    [/end the live ballot first/i, "End the live ballot first."],
    [/release the results first/i, "Release the results first (The envelope)."],
    [/already added to results/i, "Those winners were already added."],
    [/no category was voted on/i, "No category got any votes."],
    [/at least one category/i, "Add at least one category."],
]
export const friendlyLiveError = (msg: string | undefined): string => FRIENDLY.find(([re]) => re.test(msg ?? ""))?.[1] ?? "Couldn't do that. Try again."

// The live functions are not in the generated types until they are regenerated after the migration runs.
type Rpc = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }> }
const loose = supabase as unknown as Rpc

async function call<T>(fn: string, args: Record<string, unknown> | undefined, client: Rpc): Promise<T> {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw new Error(friendlyLiveError(error.message))
    return data as T
}

export const fetchLiveState = (client: Rpc = loose) => call<LiveState>("live_state", undefined, client)
export const fetchLiveAdmin = (client: Rpc = loose) => call<LiveAdmin>("live_admin", undefined, client)
export const fetchLiveScreen = (client: Rpc = loose) => call<LiveScreen>("live_screen", undefined, client)
export const liveCreate = (name: string, startMode: "ceremony" | "hand", categories: NewLiveCategory[], client: Rpc = loose) =>
    call<string>("live_create", { p_name: name, p_start_mode: startMode, p_categories: categories }, client)
export const liveGoLive = (ballot: string, client: Rpc = loose) => call<void>("live_go_live", { p_ballot: ballot }, client)
export const liveEnd = (ballot: string, client: Rpc = loose) => call<void>("live_end", { p_ballot: ballot }, client)
export const liveDiscard = (ballot: string, client: Rpc = loose) => call<void>("live_discard", { p_ballot: ballot }, client)
export const liveOpenCategory = (cat: string, client: Rpc = loose) => call<void>("live_open_category", { p_cat: cat }, client)
export const liveCloseCategory = (cat: string, client: Rpc = loose) => call<void>("live_close_category", { p_cat: cat }, client)
export const liveVote = (cat: string, nominee: string, client: Rpc = loose) => call<void>("live_vote", { p_cat: cat, p_nominee: nominee }, client)
export const livePublish = (ballot: string, client: Rpc = loose) => call<string>("live_publish", { p_ballot: ballot }, client)
