import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestBridges } from '../public/bridge-spotter.mjs';

test('spotter proposes only catalog-resolved cross-domain typed links', () => {
  const catalog = [{id:'p:GR',name:'General relativity',kind:'physics'},{id:'m:DG',name:'Differential geometry',kind:'math'},{id:'p:QM',name:'Quantum mechanics',kind:'physics'}];
  const rels = [{source:'General relativity',target:'Differential geometry',type:'uses',basis:'Manifold formulation.'},{source:'Quantum mechanics',target:'Unknown',type:'uses'}];
  const result = suggestBridges(catalog,rels);
  assert.equal(result.length,1);
  assert.equal(result[0].aId,'p:GR');
  assert.equal(result[0].bId,'m:DG');
  assert.equal(result[0].proposalOnly,true);
  assert.match(result[0].reasons.join(' '),/Manifold formulation/);
});

test('all four declared fusion relationships can resolve to catalog pairs', () => {
  const catalog = [
    {id:'p:GR',name:'General relativity',kind:'physics'},
    {id:'m:DG',name:'Differential geometry',kind:'math'},
    {id:'p:QM',name:'Quantum mechanics',kind:'physics'},
    {id:'m:HS',name:'Hilbert spaces',kind:'math'},
    {id:'p:EM',name:'Electromagnetism',kind:'physics'},
    {id:'m:DF',name:'Differential forms',kind:'math'},
    {id:'p:CM',name:'Classical mechanics',kind:'physics'},
    {id:'m:SG',name:'Symplectic geometry',kind:'math'},
  ];
  const rels = [
    {source:'General relativity',target:'Differential geometry',type:'uses',basis:'A'},
    {source:'Quantum mechanics',target:'Hilbert spaces',type:'formulated in',basis:'B'},
    {source:'Electromagnetism',target:'Differential forms',type:'can be expressed with',basis:'C'},
    {source:'Classical mechanics',target:'Symplectic geometry',type:'uses',basis:'D'},
  ];
  assert.equal(suggestBridges(catalog, rels).length, 4);
});
