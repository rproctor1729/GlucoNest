const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const read = (f) => fs.readFileSync(f, 'utf8');
const files = ['src/data/doctors/doctorsData.ts', 'src/components/doctors/DoctorCard.tsx', 'src/components/doctors/DoctorProfileModal.tsx',
  'src/data/store/productsData.ts', 'src/components/store/ProductCard.tsx', 'src/components/store/ProductDetailModal.tsx'];
test('doctors and store never show rankings, star ratings, prices or stock', () => {
  for (const f of files) {
    const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
    assert.doesNotMatch(code, /\b(starRating|stars?|rankedBy|topRated|bestDoctor|inStock|outOfStock|testimonial)\b/i, f);
    assert.doesNotMatch(code, /[₹$€£]\s?\d/, f);
  }
});
test('doctor listings carry the no-endorsement disclaimer', () => {
  assert.match(read('src/data/doctors/doctorsData.ts'), /does not represent an endorsement, ranking, or medical recommendation/);
});
