import type { CheerioAPI } from 'cheerio';

export interface TableCell {
  html: string;
  text: string;
  row: number;
  rowspan: number;
}

/**
 * Convert a HTML table into columns of cells, after https://github.com/misterparser/cheerio-tableparser.
 * Cells spanning several rows or columns are repeated in each of them.
 *
 * @returns columns[x][y], with gaps where a row has fewer cells
 */
export default function parseTable($: CheerioAPI): (TableCell | undefined)[][] {
  const columns: (TableCell | undefined)[][] = [];

  $('tr').each((row, tr) => {
    let x = 0;
    $('td, th', tr).each((_, td) => {
      const rowspan = parseInt($(td).attr('rowspan') || '1');
      const colspan = parseInt($(td).attr('colspan') || '1');
      const cell = {
        html: $(td).html() || '',
        text: $(td).text().trim(),
        row,
        rowspan,
      };

      for (let dy = 0; dy < rowspan; dy++) {
        for (let dx = 0; dx < colspan; dx++) {
          let column = (columns[x + dx] ??= []);
          while (column[row + dy] !== undefined) {
            x += 1;
            column = columns[x + dx] ??= [];
          }
          column[row + dy] = cell;
        }
      }
      x += 1;
    });
  });

  return columns;
}
