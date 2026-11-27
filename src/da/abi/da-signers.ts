export const daSignersAbi = [
	{
		type: "event",
		name: "NewSigner",
		inputs: [
			{ name: "signer", type: "address", indexed: true },
			{
				name: "pkG1",
				type: "tuple",
				indexed: false,
				components: [
					{ name: "X", type: "uint256" },
					{ name: "Y", type: "uint256" },
				],
			},
			{
				name: "pkG2",
				type: "tuple",
				indexed: false,
				components: [
					{ name: "X", type: "uint256[2]" },
					{ name: "Y", type: "uint256[2]" },
				],
			},
		],
	},
	{
		type: "event",
		name: "SocketUpdated",
		inputs: [
			{ name: "signer", type: "address", indexed: true },
			{ name: "socket", type: "string", indexed: false },
		],
	},
	{
		type: "function",
		name: "epochNumber",
		stateMutability: "view",
		inputs: [],
		outputs: [{ name: "", type: "uint256" }],
	},
	{
		type: "function",
		name: "lastFinalizedEpoch",
		stateMutability: "view",
		inputs: [],
		outputs: [{ name: "", type: "uint256" }],
	},
	{
		type: "function",
		name: "expectedEpoch",
		stateMutability: "view",
		inputs: [],
		outputs: [{ name: "", type: "uint256" }],
	},
	{
		type: "function",
		name: "quorumCount",
		stateMutability: "view",
		inputs: [{ name: "epoch", type: "uint256" }],
		outputs: [{ name: "", type: "uint256" }],
	},
] as const
