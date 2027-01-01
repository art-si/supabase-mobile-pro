import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
import { prepareDockShader } from '../mobile-x-project.mjs'

const engine = coreSource('vendor/liquid-glass/engine.ts')

test('Android translates the same tab optics from TypeScript as from the assembled WebGL fragment', () => {
  const file = ts.createSourceFile('engine.ts', engine, ts.ScriptTarget.Latest)
  const fragment = file.statements.filter(ts.isVariableStatement)
    .flatMap(statement => statement.declarationList.declarations)
    .find(declaration => declaration.name.getText(file) === 'FRAGMENT')
  function join(node) {
    if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text
    assert.ok(ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
    return join(node.left) + join(node.right)
  }
  const shader = prepareDockShader(engine)
  assert.equal(shader, prepareDockShader(join(fragment.initializer)))
  assert.doesNotMatch(shader, /[`$]|\/\/|#endif/)
})

test('static template joins are accepted but dynamic shader expressions fail before packaging', () => {
  const source = 'float tabProfile() {}\nvec3 tabLens() { textureLod(uFront, p, 0.0); }\nvec4 tabFace() {}\n#endif'
  assert.equal(prepareDockShader(source.replaceAll('\n', '\r\n')), prepareDockShader(source))
  const insert = value => source.replace('vec3 tabLens', () => value + 'vec3 tabLens')
  assert.equal(prepareDockShader(source.replaceAll('\n', '\r\n')), prepareDockShader(source))
  assert.equal(prepareDockShader(insert('` +\r\n // `tabLens`\r\n  `')), prepareDockShader(source))
  for (const expression of ['` + computed + `', '${computed}']) {
    assert.throws(() => prepareDockShader(insert(expression)), /static GLSL/)
  }
})
