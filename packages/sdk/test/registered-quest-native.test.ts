import {expect,test} from 'vitest';
import {parseQuestStepRows,parseQuestHintRows} from '@wildshard/format/questSteps';

// Detached, unplayed roots exercise the original native laws; no game state is lent.
const steps={version:1,steps:[{id:'wait',kind:'wait',seconds:-0,effects:[{kind:'notice',text:'Ready'}]}],guards:[{id:'gate',actor:'guard',message:'Wait'}]};
const hints={hostile:['guard'],scanEvery:.2,maxScan:16,windupRadius:10,hints:[{control:'dodge',when:[{kind:'windup',seconds:2.5}]}],system:{id:'hints',after:[],before:[]}};
// HA18 (format 0.113) retired quests/wake-boss.json; HA22 (format 0.117) quests/steps.json; format 0.121 quests/hints.json.
// Their row parsers stay, so the tests below keep the rows' own laws.
test('quest hint rows keep their input and all semantic identity refusals',()=>{
 const input=structuredClone(hints),before=structuredClone(input);
 expect(parseQuestHintRows(input)).toEqual(before);expect(input).toEqual(before);
 expect(()=>parseQuestHintRows({...hints,hints:[...hints.hints,...hints.hints]})).toThrow();
});
test('quest roots retain negative zero before the unchanged original JSON encoder',()=>{
 const row=parseQuestStepRows(steps).steps[0];expect(Object.is(row?.kind==='wait'?row.seconds:undefined,-0)).toBe(true);
});
