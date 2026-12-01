import { NextResponse } from "next/server";

/** Importação de CSV do Google Ads é feita só no navegador (localStorage). */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "A importação de CSV é feita apenas neste navegador. Use a área de arrastar na tela Relatórios → Fractal + Google Ads.",
    },
    { status: 410 },
  );
}