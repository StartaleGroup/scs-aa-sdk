import type {
  Chain,
  Client,
  PublicClient,
  Transport,
  WaitForTransactionReceiptParameters,
  WaitForTransactionReceiptReturnType
} from "viem"
import type { SmartAccount } from "viem/account-abstraction"
import { parseAccount } from "viem/utils"
import { AccountNotFoundError } from "../../../account/utils/AccountNotFound"

export async function waitForTransactionReceipt<
  TAccount extends SmartAccount | undefined
>(
  client: Client<Transport, Chain | undefined, TAccount>,
  parameters: WaitForTransactionReceiptParameters & { account?: TAccount }
): Promise<WaitForTransactionReceiptReturnType> {
  const override = parameters.account
  const account_ = override === undefined ? client.account : override
  if (!account_)
    throw new AccountNotFoundError({
      docsPath: "/docs/actions/wallet/waitForTransactionReceipt"
    })

  const account = parseAccount(account_) as SmartAccount
  const accountClient = account?.client as PublicClient

  if (!accountClient) throw new Error("Requires a Public Client")

  if (override === undefined && !("account" in parameters)) {
    return accountClient.waitForTransactionReceipt(parameters)
  }

  // A separate target lets us hide account even when the input is frozen.
  const options = new Proxy<WaitForTransactionReceiptParameters>(
    Object.create(null),
    {
      get: (_, key) =>
        key === "account" ? undefined : Reflect.get(parameters, key),
      has: (_, key) => key !== "account" && Reflect.has(parameters, key),
      ownKeys: () =>
        Reflect.ownKeys(parameters).filter((key) => key !== "account"),
      getOwnPropertyDescriptor: (_, key) => {
        if (key === "account") return undefined
        const descriptor = Reflect.getOwnPropertyDescriptor(parameters, key)
        return descriptor && { ...descriptor, configurable: true }
      }
    }
  )

  return accountClient.waitForTransactionReceipt(options)
}
