export const daEntranceAbi = [
	{
		type: "event",
		name: "DataUpload",
		inputs: [
			{ name: "dataRoot", type: "bytes32", indexed: false },
			{ name: "epoch", type: "uint256", indexed: false },
			{ name: "quorumId", type: "uint256", indexed: false },
		],
	},
	{
		type: "event",
		name: "ErasureCommitmentVerified",
		inputs: [
			{ name: "dataRoot", type: "bytes32", indexed: false },
			{ name: "epoch", type: "uint256", indexed: false },
			{ name: "quorumId", type: "uint256", indexed: false },
		],
	},
	{
		type: "event",
		name: "DAReward",
		inputs: [
			{ name: "beneficiary", type: "address", indexed: true },
			{ name: "sampleRound", type: "uint256", indexed: true },
			{ name: "epoch", type: "uint256", indexed: true },
			{ name: "quorumId", type: "uint256", indexed: false },
			{ name: "dataRoot", type: "bytes32", indexed: false },
			{ name: "quality", type: "uint256", indexed: false },
			{ name: "lineIndex", type: "uint256", indexed: false },
			{ name: "sublineIndex", type: "uint256", indexed: false },
			{ name: "reward", type: "uint256", indexed: false },
		],
	},
	{
		type: "event",
		name: "NewSampleRound",
		inputs: [
			{ name: "sampleRound", type: "uint256", indexed: true },
			{ name: "sampleHeight", type: "uint256", indexed: false },
			{ name: "sampleSeed", type: "bytes32", indexed: false },
			{ name: "podasTarget", type: "uint256", indexed: false },
		],
	},
	{
		type: "function",
		name: "commitmentExists",
		stateMutability: "view",
		inputs: [
			{ name: "_dataRoot", type: "bytes32" },
			{ name: "_epoch", type: "uint256" },
			{ name: "_quorumId", type: "uint256" },
		],
		outputs: [{ name: "", type: "bool" }],
	},
] as const
