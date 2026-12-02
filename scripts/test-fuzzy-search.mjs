import assert from 'node:assert/strict';
import { isFuzzyMatch } from '../src/utils/fuzzySearch.ts';

assert.equal(isFuzzyMatch('Flexão de Braços', 'flexao'), true, 'search should ignore accents');
assert.equal(isFuzzyMatch('Barra fixa pronada', 'barra fixa'), true, 'search should match phrases');
assert.equal(isFuzzyMatch('Flexão escapular', 'flexao esclapular'), true, 'search should tolerate a small typo');
assert.equal(isFuzzyMatch('A flexão normal', 'zzflexaonnn'), false, 'search must not match short words inside nonsense queries');
assert.equal(isFuzzyMatch('Agachamento livre', 'xyzq-999'), false, 'unrelated queries should not match');
