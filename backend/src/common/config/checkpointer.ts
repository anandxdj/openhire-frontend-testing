import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

let saver: PostgresSaver | null = null;

/** LangGraph durable checkpointer (spec R11, R57–R60). Uses the raw Postgres
 *  connection string — the Supabase JS client cannot back the checkpointer. */
export const getCheckpointer = (): PostgresSaver => {
  if (saver) return saver;
  const connString = process.env.SUPABASE_DB_URL;
  if (!connString) {
    throw new Error('SUPABASE_DB_URL is required for the LangGraph PostgresSaver checkpointer');
  }
  saver = PostgresSaver.fromConnString(connString);
  return saver;
};

/** Creates checkpoint tables if absent. Call once at boot. */
export const setupCheckpointer = async () => {
  const cp = getCheckpointer();
  await cp.setup();
  console.log('[Checkpointer] PostgresSaver ready 💾');
  return cp;
};
