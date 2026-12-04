import { useCallback, useEffect, useRef, useState } from "react"

/** Calls `load` now and every `ms` while the tab is visible. data is undefined until the first answer. */
export function usePoll<T>(load: () => Promise<T>, ms: number): { data: T | undefined; error: boolean; reload: () => void } {
    const [data, setData] = useState<T | undefined>(undefined)
    const [error, setError] = useState(false)
    const loadRef = useRef(load)
    loadRef.current = load
    const alive = useRef(true)
    const run = useCallback(() => {
        loadRef.current().then(
            (d) => {
                if (!alive.current) return
                setData(d)
                setError(false)
            },
            () => alive.current && setError(true),
        )
    }, [])
    useEffect(() => {
        alive.current = true
        run()
        const t = window.setInterval(() => {
            if (document.visibilityState === "visible") run()
        }, ms)
        return () => {
            alive.current = false
            window.clearInterval(t)
        }
    }, [run, ms])
    return { data, error, reload: run }
}
