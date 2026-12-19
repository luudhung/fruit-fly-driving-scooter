/** Decode public Nuxt SSR literals without executing website JavaScript. */
import ts from 'typescript';
export function readNuxtReferenceData(html) {
 const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).find(s=>s.startsWith('window.__NUXT__='));
 if (!script || script.length > 8_000_000) throw Error('Missing or oversized public reference payload');
 const file=ts.createSourceFile('reference.js',script,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
 const statement=file.statements[0],expression=statement?.expression;
 if(file.parseDiagnostics.length||file.statements.length!==1||!ts.isBinaryExpression(expression)||expression.left.getText(file)!=='window.__NUXT__'||expression.operatorToken.kind!==ts.SyntaxKind.EqualsToken)throw Error('Unexpected public reference wrapper');
 let budget=2000000;
 function read(node,env=new Map(),depth=0){
  if(--budget<0||depth>30)throw Error('Oversized public reference expression');
  const next=n=>read(n,env,depth+1);
  if(ts.isParenthesizedExpression(node))return next(node.expression);
  if(ts.isStringLiteral(node)||ts.isNumericLiteral(node))return ts.isNumericLiteral(node)?Number(node.text):node.text;
  if(node.kind===ts.SyntaxKind.TrueKeyword)return true;if(node.kind===ts.SyntaxKind.FalseKeyword)return false;if(node.kind===ts.SyntaxKind.NullKeyword)return null;
  if(ts.isIdentifier(node)&&env.has(node.text))return env.get(node.text);
  if(ts.isArrayLiteralExpression(node))return node.elements.map(next);
  if(ts.isObjectLiteralExpression(node)){const result=Object.create(null);for(const p of node.properties){if(!ts.isPropertyAssignment(p)||!(ts.isIdentifier(p.name)||ts.isStringLiteral(p.name)||ts.isNumericLiteral(p.name)))throw Error('Unexpected public reference property');const key=p.name.text;if(['__proto__','constructor','prototype'].includes(key))throw Error('Unsafe public reference key');result[key]=next(p.initializer);}return result;}
  if(ts.isPrefixUnaryExpression(node)&&[ts.SyntaxKind.MinusToken,ts.SyntaxKind.PlusToken].includes(node.operator)){const value=next(node.operand);if(typeof value!=='number')throw Error('Invalid public reference number');return node.operator===ts.SyntaxKind.MinusToken?-value:value;}
  if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='Set'&&node.arguments?.length===1&&ts.isArrayLiteralExpression(node.arguments[0])&&node.arguments[0].elements.length===0)return [];
  if(ts.isVoidExpression(node)&&ts.isNumericLiteral(node.expression)&&node.expression.text==='0')return undefined;
  if(ts.isCallExpression(node)){let fn=node.expression;while(ts.isParenthesizedExpression(fn))fn=fn.expression;if(!ts.isFunctionExpression(fn)||fn.body.statements.length!==1||!ts.isReturnStatement(fn.body.statements[0])||fn.parameters.length!==node.arguments.length)throw Error('Nonliteral website code is forbidden');const local=new Map(env);fn.parameters.forEach((p,i)=>{if(!ts.isIdentifier(p.name))throw Error('Unexpected reference parameter');local.set(p.name.text,next(node.arguments[i]));});return read(fn.body.statements[0].expression,local,depth+1);}
  throw Error('Nonliteral website code is forbidden: '+ts.SyntaxKind[node.kind]);
 }
 return read(expression.right);
}
