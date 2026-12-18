import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as Firebird from "node-firebird";
import { patchLegacyUdfShims } from "./firebird-materialize";

/**
 * Shims de UDF contra um Firebird 5 real e um banco DESCARTAVEL (o teste cria funcao e procedure nele). Gated por env:
 *
 *   docker run -d --rm --name cw-fb5-test -p 127.0.0.1:3055:3050 -e FIREBIRD_ROOT_PASSWORD=cwtest \
 *     -e FIREBIRD_DATABASE=test.fdb firebirdsql/firebird:5
 *   MSYS_NO_PATHCONV=1 CW_TEST_FIREBIRD_SHIM_DATABASE=/var/lib/firebird/data/test.fdb CW_TEST_FIREBIRD_HOST=127.0.0.1 \
 *     CW_TEST_FIREBIRD_PORT=3055 CW_TEST_FIREBIRD_PASSWORD=cwtest npx vitest run firebird-udf-shims
 */
const database = process.env.CW_TEST_FIREBIRD_SHIM_DATABASE;
const d = database ? describe : describe.skip;

d("shims de UDF legada (Firebird real)", () => {
  let db: Firebird.Database;

  beforeAll(async () => {
    db = await Firebird.attachAsync({
      host: process.env.CW_TEST_FIREBIRD_HOST, port: Number(process.env.CW_TEST_FIREBIRD_PORT ?? 3050), database,
      user: process.env.CW_TEST_FIREBIRD_USER ?? "SYSDBA", password: process.env.CW_TEST_FIREBIRD_PASSWORD,
    });
    // Mesma declaracao do catalogo do Siecon: existe no banco, mas a biblioteca nao esta no servidor.
    await db.queryAsync(`DECLARE EXTERNAL FUNCTION LONGPARSE CSTRING(16383), INTEGER, CSTRING(31), SMALLINT
      RETURNS CSTRING(16383) ENTRY_POINT 'fn_wordnum' MODULE_NAME 'rfunc'`);
  });
  afterAll(async () => {
    await db.queryAsync("DROP FUNCTION LONGPARSE").catch(() => undefined);
    await db.detachAsync();
  });

  const parse = async (lista: string | null, n: number, delims: string, vazios: number) => {
    const lit = lista === null ? "NULL" : `'${lista}'`;
    const rows = await db.queryAsync<{ R: string }>(`SELECT LONGPARSE(${lit}, ${n}, '${delims}', ${vazios}) AS R FROM RDB$DATABASE`);
    return rows[0]!.R;
  };

  it("LONGPARSE falha sem o shim e passa a funcionar com ele", async () => {
    await expect(parse("a,b", 1, ",", 0)).rejects.toThrow(/LONGPARSE/);
    await patchLegacyUdfShims(db);
    expect(await parse("a,b", 1, ",", 0)).toBe("a");
  });

  it("LONGPARSE segue a fn_wordnum da rfunc", async () => {
    expect(await parse("a,b,c", 3, ",", 0)).toBe("c");
    expect(await parse("a,b,c", 4, ",", 0)).toBe(""); // e assim que o ERP sabe parar o laco
    expect(await parse("-1", 1, ",", 0)).toBe("-1");
    expect(await parse("a b;c", 3, " ;", 0)).toBe("c"); // conjunto de separadores
    expect(await parse("a,,b", 2, ",", 0)).toBe("b"); // vazios ignorados
    expect(await parse(",a", 1, ",", 0)).toBe("a");
    expect(await parse("a,,b", 2, ",", 1)).toBe(""); // vazios contados
    expect(await parse("a,,b", 3, ",", 1)).toBe("b");
    expect(await parse("", 1, ",", 0)).toBe("");
    expect(await parse(null, 1, ",", 0)).toBe("");
  });
});
