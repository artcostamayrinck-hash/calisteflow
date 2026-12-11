// Resolve imports sem extensão para .ts, para rodar com node --experimental-strip-types.
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      // cai no resolvedor padrão
    }
  }
  return nextResolve(specifier, context);
}

/** Assets de imagem não existem no Node: devolvem um caminho fictício. */
export async function load(url, context, nextLoad) {
  if (/\.(webp|png|jpe?g|svg)$/.test(url.split('?')[0])) {
    return { format: 'module', source: 'export default "asset://test";', shortCircuit: true };
  }
  return nextLoad(url, context);
}