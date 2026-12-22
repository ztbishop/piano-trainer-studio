import {test} from 'node:test';
import assert from 'node:assert/strict';
import {correctedOrder, readCorrections, replaceCorrection} from '../js/pdf-repeat-controls.js';

const song = [1,2,3,4,5,6,7,8,9,10,11,12];
const repeat = {from:5,through:8,first:1};
const ending = {from:9,through:9,first:6};

test('one repeat shifts the rest, including subsequent written jumps', () => {
  const route = [...song,9,10,12];
  assert.deepEqual(correctedOrder(route,[repeat],12), [1,2,3,4,1,2,3,4,5,6,7,8,5,6,8]);
  assert.deepEqual(correctedOrder(route,[],12),route);
  assert.deepEqual(correctedOrder(song,[repeat,ending],12), [1,2,3,4,1,2,3,4,6,7,8,9]);
  assert.deepEqual(correctedOrder(song,[ending],12), [1,2,3,4,5,6,7,8,6,7,8,9]);
});

test('an intro or missing passage consumes no PDF boxes', () => {
  const intro = {from:1,through:2,first:null};
  const gap = {from:9,through:10,first:null};
  assert.deepEqual(correctedOrder(song,[intro,repeat,gap],12), [null,null,1,2,1,2,3,4,null,null,5,6]);
  assert.deepEqual(correctedOrder(song,[{from:10,through:10,first:12}],12).slice(-3),[12,null,null]);
});

test('overlap preserves either side, editing replaces the whole row', () => {
  const change = {from:6,through:7,first:4};
  assert.deepEqual(replaceCorrection([repeat,ending],change),
    [{from:5,through:5,first:1},change,{from:8,through:8,first:4},ending]);
  assert.deepEqual(replaceCorrection([repeat,ending],change,repeat),[change,ending]);
  const edits = [repeat,ending], order = correctedOrder(song,edits,12);
  assert.deepEqual(readCorrections(song,order,JSON.parse(JSON.stringify(edits)),12),edits);
});

test('legacy ranges and inconsistent metadata retain exact old destinations', () => {
  const order = [1,2,3,4,1,2,7,8,null,10,11,12];
  for (const saved of [undefined,[repeat],[ending,repeat],[null],[{...repeat,first:0}]]) {
    const edits = readCorrections(song,order,saved,12);
    assert.deepEqual(correctedOrder(song,edits,12),order);
    assert.deepEqual(correctedOrder(song,replaceCorrection(edits,ending),12).slice(0,8),order.slice(0,8));
  }
});
