import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { databaseName, sqlBatches, order, runBatches } from './setup.mjs';

test('nombres limitados a bases de OrigenesSV, sin inyeccion SQL',()=>{
  for(const s of ['OrigenesSV','OrigenesSV_Dev','OrigenesSV_Dev2']) assert.equal(databaseName(s),s);
  for(const s of ['master','OrigenesSV; DROP DATABASE x','OrigenesSV_','OrigenesSV_x y']) assert.throws(()=>databaseName(s));
});
test('interpreta GO y ON ERROR EXIT con finales de linea de Windows',()=>{
  assert.deepEqual(sqlBatches(':ON ERROR EXIT\r\nUSE OrigenesSV;\r\nGO\r\nSELECT 1;\r\ngo -- comentario\r\n','OrigenesSV_Test'),['USE OrigenesSV_Test;','SELECT 1;']);
});
test('rechaza directivas SQLCMD no implementadas',()=>{
  for(const s of [':r other.sql','GO 3','!! echo a']) assert.throws(()=>sqlBatches(s,'OrigenesSV'));
});
test('lee los siete scripts reales y crea la base elegida antes de los objetos',()=>{
  const files=order.map(file=>sqlBatches(readFileSync(new URL('../database/'+file,import.meta.url),'utf8'),'OrigenesSV_Test'));
  assert.equal(files.length,7);
  assert.ok(files.every(b=>b.length>0));
  assert.ok(files[0].some(s=>/CREATE DATABASE OrigenesSV_Test\b/i.test(s)));
  assert.ok(files[0].some(s=>/DB_ID\(N'OrigenesSV_Test'\)/i.test(s)));
  assert.ok(files.flat().every(s=>!/^\s*GO\s*$/im.test(s)));
  assert.ok(order.indexOf('05_functions.sql')<order.indexOf('03_procedures.sql'));
});
test('ejecuta secuencialmente y se detiene al primer error',async()=>{
  const visited=[];
  await assert.rejects(runBatches([{file:'a.sql',batches:['uno','dos','tres']},{file:'b.sql',batches:['cuatro']}],async s=>{visited.push(s);if(s==='dos')throw new Error('error de prueba');}),/a\.sql, lote 2/);
  assert.deepEqual(visited,['uno','dos']);
});
