import { setupServer } from 'msw/node';
import { handlers } from './handlers';
import { voiceHandler } from './voice';

export const server = setupServer(...handlers, voiceHandler);
