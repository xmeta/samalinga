import {parseSentence} from "./index.mjs";
try { if(process.argv.length!==3)throw Error("Usage: node parser/cli.mjs \"sentence\""); console.log(JSON.stringify(parseSentence(process.argv[2]),null,2)); } catch(e){console.error(e.message);process.exitCode=1;}
