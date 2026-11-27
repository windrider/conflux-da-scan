import { type Chain, defineChain } from "viem"
import { LOCAL_ESPACE_CHAIN_ID, LOCAL_ESPACE_RPC_URL } from "../da/config"

export function createLocalESpaceChain(rpcUrl = LOCAL_ESPACE_RPC_URL): Chain {
	return defineChain({
		id: LOCAL_ESPACE_CHAIN_ID,
		name: "Conflux eSpace Dev",
		nativeCurrency: {
			decimals: 18,
			name: "CFX",
			symbol: "CFX",
		},
		rpcUrls: {
			default: {
				http: [rpcUrl],
			},
		},
		testnet: true,
	})
}

export const localESpaceChain = createLocalESpaceChain()
