#!/usr/bin/env node
// Zone-words guard (meta HOST-AUDIT, "Zone names beyond engine"): this platform repo names no zone, in code, comments,
// docs or paths. A zone's name belongs in its shard repo. The words are engine's (`src/scripts/zone-words-guard.mjs`
// there): a pinned zone's slug or display name, one word or two in a row, split on camelCase, kebab and snake, so
// `fooPineBar` and `nine-dragon` count and `spine` does not.
// Text: every tracked text file outside project/ and CHANGELOG.md (the history), without tests and fixtures (a test
// may name the shard it reads). Paths: every tracked path outside project/.
// zone-words-guard.baseline.json holds the files allowed to name a zone, with their counts. It may only shrink: a new
// file, or a listed file over its count, fails; a smaller count passes and asks for `--prune`. An entry that is the
// product's own data carries a one-line `why` and stays; the rest is debt, and the done-when is no debt.
// zone-words-guard.paths.json is the same, shrink-only, for paths. A key ending in `/` in either file is a folder: its
// files' names count together, and every path under it is listed.
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const HERE=import.meta.dirname;
const BASELINE_FILE=join(HERE,'zone-words-guard.baseline.json');
const PATHS_FILE=join(HERE,'zone-words-guard.paths.json');
const HISTORY=/^(?:project\/|CHANGELOG\.md$)/u;
const SKIP=/(?:^|\/)(?:test|tests|fixtures|__fixtures__)\/|\.(?:test|spec|proof)\.|(?:^|\/)zone-words-guard\./u;
const BINARY=/\.(?:png|jpe?g|webp|gif|avif|ico|glb|gltf|bin|ktx2|basis|hdr|exr|ogg|mp3|wav|flac|mp4|webm|woff2?|ttf|otf|gz|zip|br|zst|pyc|wasm|pdf|blend)$/iu;
/** A zone's one-word names. */
const SINGLE=new Set(['driftwood','pine','nalati','sunscar','glowfen','brasscap','mossgate','cratefall','ninedragon','farreach','skyreach','mirrorsalt']);
/** A zone's two-word names, as their two words in a row. */
const PAIRS=[['nine','dragon'],['far','reach'],['sky','reach'],['mirror','salt'],['signal','dunes']];

/** @param {string} text */
function words(text){return text.replace(/([a-z0-9])([A-Z])/gu,'$1 $2').toLowerCase().split(/[^a-z0-9]+/u).filter(Boolean);}

/** How many zone names a text carries. @param {string} text */
export function zoneWordCount(text){
  const list=words(text);let count=0;
  for(let at=0;at<list.length;at++){
    if(SINGLE.has(list[at]??'')){count++;continue;}
    if(PAIRS.some(([a,b])=>list[at]===a&&list[at+1]===b)){count++;at++;}
  }
  return count;
}

/** Every text file in scope that names a zone, with its count. @param {{ paths: readonly string[], read: (path: string) => string }} input */
export function zoneWordOffenders({paths,read}){
  /** @type {Record<string, number>} */
  const found={};
  for(const path of [...paths].sort()){
    if(HISTORY.test(path)||SKIP.test(path)||BINARY.test(path))continue;
    let text;
    try{text=read(path);}catch{continue;}
    if(text.includes('\u0000'))continue;
    const count=zoneWordCount(text);
    if(count>0)found[path]=count;
  }
  return found;
}

/** Every tracked path outside project/ whose own name names a zone. @param {readonly string[]} paths */
export function zonePathOffenders(paths){
  return paths.filter(path=>!path.startsWith('project/')&&zoneWordCount(path)>0).sort();
}

/** Fold each count under a folder key (one ending in `/`) into that key. @param {Record<string, number>} found @param {readonly string[]} keys */
export function fold(found,keys){
  const folders=keys.filter(key=>key.endsWith('/'));
  /** @type {Record<string, number>} */
  const out={};
  for(const [path,count] of Object.entries(found)){const key=folders.find(folder=>path.startsWith(folder))??path;out[key]=(out[key]??0)+count;}
  return out;
}

/** Whether the paths list holds a path, itself or a folder above it. @param {readonly string[]} listed @param {string} path */
export function listedPath(listed,path){return listed.some(entry=>entry===path||(entry.endsWith('/')&&path.startsWith(entry)));}

/** @typedef {number | { count: number, why: string }} Entry */
/** @param {Entry | undefined} entry */
const countOf=entry=>typeof entry==='number'?entry:entry?.count??0;

/** Compare with the shrink-only baseline. @param {Record<string, number>} found @param {Record<string, Entry>} baseline */
export function judge(found,baseline){
  const added=Object.keys(found).filter(path=>(found[path]??0)>countOf(baseline[path])).map(path=>`${path} (${found[path]}, baseline ${countOf(baseline[path])})`);
  const shrunk=Object.keys(baseline).filter(path=>(found[path]??0)<countOf(baseline[path]));
  const debt=Object.keys(baseline).filter(path=>typeof baseline[path]==='number');
  return {added,shrunk,debt};
}

if(import.meta.url===`file://${process.argv[1]}`){
  const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:HERE,encoding:'utf8'}).trim();
  const tracked=execFileSync('git',['ls-files'],{cwd:root,encoding:'utf8',maxBuffer:1<<28}).split('\n').filter(Boolean)
    .filter(path=>existsSync(join(root,path)));
  const prune=process.argv.includes('--prune');
  const named=zonePathOffenders(tracked);
  /** @type {string[]} */
  const listed=existsSync(PATHS_FILE)?JSON.parse(readFileSync(PATHS_FILE,'utf8')):[];
  const kept=listed.filter(entry=>named.some(path=>listedPath([entry],path)));
  if(prune)writeFileSync(PATHS_FILE,`${JSON.stringify(kept,null,1)}\n`);
  const newPaths=named.filter(path=>!listedPath(listed,path));
  if(newPaths.length>0){
    console.error(`zone-words: a path names a zone:\n  ${newPaths.join('\n  ')}\n  Name it for what it does or holds; a zone's own files belong in its shard repo.`);
    process.exit(1);
  }
  /** @type {Record<string, Entry>} */
  const baseline=existsSync(BASELINE_FILE)?JSON.parse(readFileSync(BASELINE_FILE,'utf8')):{};
  const found=fold(zoneWordOffenders({paths:tracked,read:path=>readFileSync(join(root,path),'utf8')}),Object.keys(baseline));
  if(prune){
    const next=Object.fromEntries(Object.entries(baseline).flatMap(([path,entry])=>{
      const now=Math.min(countOf(entry),found[path]??0);
      return now>0?[[path,typeof entry==='number'?now:{...entry,count:now}]]:[];}));
    writeFileSync(BASELINE_FILE,`${JSON.stringify(next,null,1)}\n`);
    console.log(`zone-words: pruned to ${Object.keys(next).length} files and ${named.length} paths`);
    process.exit(0);
  }
  const {added,shrunk,debt}=judge(found,baseline);
  if(added.length>0){
    console.error(`zone-words: names a zone:\n  ${added.join('\n  ')}\n  Name the mechanic, not the zone; a zone's own data belongs in its shard repo.`);
    process.exit(1);
  }
  if(shrunk.length>0||kept.length<listed.length)console.log('zone-words: the baseline shrank; run node <this script> --prune');
  const total=Object.values(found).reduce((sum,count)=>sum+count,0);
  console.log(`zone-words: ${total} zone names in ${Object.keys(found).length} files (${debt.length} debt), ${named.length} paths (shrink-only)`);
}
