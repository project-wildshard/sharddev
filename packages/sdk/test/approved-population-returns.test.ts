import {expect,test} from 'vitest';
import * as v from 'valibot';
import {PopulationProjectionSchema} from '@wildshard/format/populationProjection';
import {PerchBodyFileSchema} from '@wildshard/format/mixedPopulation';
import fixture from './fixtures/approved-population-returns.json' with {type:'json'};

// format 0.89.0 deleted actors/projection.json (HOST-AUDIT HA2) and 0.121 poses/monkey.json (HA15);
// their schemas still guard the guests below.
test('projection and perch reject partial native guests without touching the general body binding',()=>{
 const projection=v.parse(PopulationProjectionSchema,JSON.parse(fixture['actors/projection.json'].body));
 for(const program of [{...projection.practice.program,script:null},{...projection.practice.program,bytes:1},
  {...projection.practice.program,signal:'not-in-the-original-envelope'}])
  expect(()=>v.parse(PopulationProjectionSchema,{...projection,practice:{...projection.practice,program}})).toThrow();
 const perch=v.parse(PerchBodyFileSchema,JSON.parse(fixture['poses/monkey.json'].body));
 expect(()=>v.parse(PerchBodyFileSchema,{...perch,clips:[]})).toThrow();
 expect(()=>v.parse(PerchBodyFileSchema,{...perch,program:{...perch.program,script:{}}})).toThrow();
 expect(()=>v.parse(PerchBodyFileSchema,{...perch,perch:{...perch.perch,root:{}}})).toThrow();
});
