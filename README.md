# Shift Studio

Edição em massa de fotos imobiliárias geradas no Gemini:
remove a marca de água (estrela no canto inferior direito), aplica filtro
imobiliário (luz, contraste, tom quente, nitidez) e exporta nos formatos padrão.

Lote processado em paralelo (4 fotos por vez); uma foto com erro é pulada sem
derrubar o restante. No modo individual, o preview é gerado em versão reduzida
(mais rápido) e o recorte é remapeado para a resolução original no download.

## Uso — interface web (recomendado)

```
cd Shift_Studio/FotoPrep
npm start
```

Abrir http://localhost:3777. Duas abas:

- **Lote (em massa)**: arraste várias fotos → escolha o filtro e os formatos →
  **Processar e baixar**. Se marcar só **Original**, mantém o tamanho de cada foto
  e apenas remove a marca. Um único resultado baixa como JPG; vários, como ZIP.
- **Individual (enquadrar)**: escolha 1 foto → o preview já sai limpo e filtrado →
  ajuste o quadro de recorte (arraste para mover, cantos para redimensionar; a
  proporção trava no formato escolhido) → **Baixar foto enquadrada**.

O filtro **Nenhum** só remove a marca; o formato **Original** mantém o tamanho.

## Uso — linha de comando (pastas)

```
node pipeline.js --src ..\img_gemini --out output --preset exterior --formats 3x4,16x9,1x1
```

- `--preset`: `exterior` (céu vivo, contraste) | `interior` (mais luz) | `neutro`
- `--formats`: `3x4` (1200×1600) `4x3` `16x9` `1x1` `9x16`

## Como funciona

1. **Marca de água**: a estrela do Gemini fica centrada a ~243px do canto
   direito/inferior. É coberta clonando a textura vizinha com máscara suavizada
   (sem emenda visível). Ajustes em [presets.js](presets.js) (`WATERMARK`).
   Nota: o SynthID (marca invisível nos pixels) permanece — só a marca visual sai.
2. **Filtro**: brilho/saturação/contraste/gamma/nitidez + matriz de branco quente.
3. **Formatos**: crop `cover` com estratégia *attention* (foca na região relevante),
   JPEG qualidade 88, metadados limpos.
