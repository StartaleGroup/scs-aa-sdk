import type {
  Address,
  Chain,
  Client,
  Hash,
  PublicClient,
  TransactionReceipt,
  Transport,
  WaitForTransactionReceiptParameters
} from "viem"
import type { SmartAccount } from "viem/account-abstraction"
import { describe, expect, test, vi } from "vitest"
import { waitForTransactionReceipt } from "./waitForTransactionReceipt"

const hash: Hash = `0x${"11".repeat(32)}`
const address: Address = "0x2222222222222222222222222222222222222222"
const receipt: TransactionReceipt = {
  blockHash: `0x${"33".repeat(32)}`,
  blockNumber: 1n,
  contractAddress: null,
  cumulativeGasUsed: 21_000n,
  effectiveGasPrice: 1n,
  from: address,
  gasUsed: 21_000n,
  logs: [],
  logsBloom: `0x${"00".repeat(256)}`,
  status: "success",
  to: address,
  transactionHash: hash,
  transactionIndex: 0,
  type: "eip1559"
}

// Only the public-client boundary is mocked; no network or signer is needed.
const makeClient = () => {
  const wait = vi
    .fn<PublicClient["waitForTransactionReceipt"]>()
    .mockResolvedValue(receipt)
  const account = {
    address,
    client: { waitForTransactionReceipt: wait }
  } as unknown as SmartAccount
  const client = { account } as Client<
    Transport,
    Chain | undefined,
    SmartAccount
  >
  return { client, account, wait }
}

describe("waitForTransactionReceipt", () => {
  test("forwards receipt waiting options to the account's public client", async () => {
    const { client, wait } = makeClient()
    const parameters = {
      hash,
      checkReplacement: false,
      confirmations: 12,
      timeout: 50,
      pollingInterval: 10,
      retryCount: 1,
      retryDelay: 5,
      onReplaced: vi.fn()
    } satisfies WaitForTransactionReceiptParameters

    await expect(waitForTransactionReceipt(client, parameters)).resolves.toBe(
      receipt
    )

    expect(wait).toHaveBeenCalledExactlyOnceWith(parameters)
  })

  test("uses an account override without forwarding it as a receipt option", async () => {
    const { client, wait } = makeClient()
    const override = makeClient()
    const parameters = {
      hash,
      confirmations: 2,
      timeout: 100,
      replacement: { from: address, nonce: 9 }
    }

    await expect(
      waitForTransactionReceipt(
        client,
        Object.freeze({
          ...parameters,
          account: override.account
        })
      )
    ).resolves.toBe(receipt)

    expect(override.wait).toHaveBeenCalledOnce()
    const [forwarded] = override.wait.mock.calls[0]
    expect({ ...forwarded }).toStrictEqual(parameters)
    expect("account" in forwarded).toBe(false)
    expect(Reflect.get(forwarded, "account")).toBeUndefined()
    expect(wait).not.toHaveBeenCalled()
  })

  test("forwards options supported by the installed viem peer", async () => {
    const { client, wait } = makeClient()
    const parameters = { hash, replacement: { from: address, nonce: 9 } }

    await waitForTransactionReceipt(client, parameters)

    expect({ ...wait.mock.calls[0][0] }).toStrictEqual(parameters)
  })

  test("preserves hash-only receipt waits", async () => {
    const { client, wait } = makeClient()

    await expect(waitForTransactionReceipt(client, { hash })).resolves.toBe(
      receipt
    )

    expect(wait).toHaveBeenCalledExactlyOnceWith({ hash })
  })

  test("reads the account and confirmation count supplied by a proxy", async () => {
    const { client, wait } = makeClient()
    const override = makeClient()
    const parameters = new Proxy(
      { hash },
      {
        get(target, key, receiver) {
          if (key === "account") return override.account
          if (key === "confirmations") return 12
          return Reflect.get(target, key, receiver)
        }
      }
    )

    await waitForTransactionReceipt(client, parameters)

    const [forwarded] = override.wait.mock.calls[0]
    expect(forwarded.confirmations).toBe(12)
    expect(Reflect.get(forwarded, "account")).toBeUndefined()
    expect(wait).not.toHaveBeenCalled()
  })

  test("skips unrelated properties of a pending transaction", async () => {
    const { client, wait } = makeClient()
    const transaction = {
      hash,
      get blockNumber() {
        throw new Error("transaction is pending")
      }
    }

    await waitForTransactionReceipt(client, transaction)

    expect(wait.mock.calls[0][0].hash).toBe(hash)
  })

  test("forwards inherited and non-enumerable receipt options", async () => {
    const { client, wait } = makeClient()
    class ReceiptWaitOptions {
      #confirmations = 12

      get hash(): Hash {
        return hash
      }

      get confirmations() {
        return this.#confirmations
      }

      onReplaced() {}
    }
    const parameters = new ReceiptWaitOptions()
    Object.defineProperty(parameters, "timeout", { value: 25 })

    await expect(waitForTransactionReceipt(client, parameters)).resolves.toBe(
      receipt
    )

    const [forwarded] = wait.mock.calls[0]
    expect(forwarded.hash).toBe(hash)
    expect(forwarded.confirmations).toBe(12)
    expect(forwarded.onReplaced).toBe(parameters.onReplaced)
    expect(forwarded.timeout).toBe(25)
  })
})
