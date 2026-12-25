import {build} from 'esbuild';
import {readFile,readdir,writeFile} from 'node:fs/promises';

const outfile='qiita-graph.bundle.mjs';
const {metafile}=await build({
  entryPoints:['qiita-graph.mjs'],outfile,bundle:true,platform:'browser',target:'es2022',
  format:'esm',minify:true,legalComments:'linked',metafile:true,
});
const packages=new Set();
for(const asset of Object.values(metafile.outputs)){
  for(const [path,stats] of Object.entries(asset.inputs)){
    if(!stats.bytesInOutput)continue;
    const pkg=path.match(/^((?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1];
    if(pkg)packages.add(pkg);
  }
}
const blocks=[];
for(const dir of [...packages].sort()){
  const {name,license,version,repository}=JSON.parse(await readFile(dir+'/package.json','utf8'));
  const files=(await readdir(dir)).filter(x=>/^(?:licen[sc]e|copying|notice)(?:[._-].+)?$/i.test(x)).sort();
  const texts=await Promise.all(files.map(async path=>`\n${path}\n${await readFile(dir+'/'+path,'utf8')}\n`));
  blocks.push(`=== ${name} ${version} (${license??'see package'}) ===\n${typeof repository==='string'?repository:repository?.url??''}\n${texts.join('')}`);
}
await writeFile('QIITA-THIRD-PARTY-NOTICES.txt','Licenses supplied by JavaScript dependencies bundled into '+outfile+'\n\n'+blocks.join('\n'));
