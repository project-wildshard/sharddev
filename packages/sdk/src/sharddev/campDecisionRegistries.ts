import { buildDecisionRegistries, type DecisionRegistries } from '@wildshard/format/decisionBindings';
import { campBodyRows } from '@wildshard/format/campParts';

/** HOST-AUDIT HA15: a shard's decision handles numbered as the room numbers them (engine shardfile/decisions.ts): the
 *  shard's own rows plus the bodies its point camps always stand (format `campBodyRows`, a point's id kept), so the
 *  modules the sdk compiles name the same handles the sim installs. An authored shard stands no camp rows of its own; a
 *  body a camp draws a number of is never named by a guest, and the room numbers those after every handle, so they move
 *  none here. A shard without point camps numbers exactly as `buildDecisionRegistries`. */
export function campDecisionRegistries(...[source, moves, worldTargets, nativeStrikeRows, scripts, nativeActors = []]: Parameters<typeof buildDecisionRegistries>): DecisionRegistries {
  const named = campBodyRows(source.creatures.camps ?? []).map(row => row.id);
  return buildDecisionRegistries(source, moves, worldTargets, nativeStrikeRows, scripts, named.length === 0 ? nativeActors : [...nativeActors, ...named]);
}
