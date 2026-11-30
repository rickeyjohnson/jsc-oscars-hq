/** The Assembly: Dakarai and Anthony. They get their own corner of the app, like the committee does. */
export const ASSEMBLY_NAMES = ["Dakarai", "Anthony"] as const

export const isAssembly = (name: string | null | undefined): boolean => !!name && ASSEMBLY_NAMES.some((n) => n.toLowerCase() === name.trim().toLowerCase())
