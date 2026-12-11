import type {
  createSmartAccountClient,
  toStartaleSmartAccount
} from "@startale-scs/aa-sdk"
import { toSmartSessionsValidator as rootValidator } from "@startale-scs/aa-sdk"
import type * as smartSessions from "@startale-scs/aa-sdk/smart-sessions"

type AssertFalse<T extends false> = T
type IsAny<T> = 0 extends 1 & T ? true : false

export type RootClientIsTyped = AssertFalse<
  IsAny<ReturnType<typeof createSmartAccountClient>>
>
export type RootAccountIsTyped = AssertFalse<
  IsAny<ReturnType<typeof toStartaleSmartAccount>>
>
export type RootValidatorIsTyped = AssertFalse<
  IsAny<ReturnType<typeof rootValidator>>
>
export type SubpathValidatorIsTyped = AssertFalse<
  IsAny<ReturnType<typeof smartSessions.toSmartSessionsValidator>>
>

// @ts-expect-error The root validator is a function. An unresolved export would be any.
export const invalidRootValidator: symbol = rootValidator
