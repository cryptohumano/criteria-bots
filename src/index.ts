import './load-env.ts';
import { logger, type IAgentRuntime, type Project, type ProjectAgent } from '@elizaos/core';
import perantoPlugin from './peranto-plugin.ts';
import alliancesPlugin from './alliances-plugin.ts';
import { character } from './character.ts';
import { alliancesCharacter } from './character-alliances.ts';

const initGrowth = ({ runtime }: { runtime: IAgentRuntime }) => {
  logger.info({ name: character.name }, 'Initializing growth agent');
};

const initAlliances = ({ runtime }: { runtime: IAgentRuntime }) => {
  logger.info({ name: alliancesCharacter.name }, 'Initializing alliances agent');
};

export const growthAgent: ProjectAgent = {
  character,
  init: async (runtime: IAgentRuntime) => initGrowth({ runtime }),
  plugins: [perantoPlugin],
};

export const alliancesAgent: ProjectAgent = {
  character: alliancesCharacter,
  init: async (runtime: IAgentRuntime) => initAlliances({ runtime }),
  plugins: [alliancesPlugin],
};

const project: Project = {
  agents: [growthAgent, alliancesAgent],
};

export { character } from './character.ts';
export { alliancesCharacter } from './character-alliances.ts';

export default project;
