import { describe, expect, it, vi } from 'vitest';
import { parse } from 'csv-string';
import { fixture } from './helpers.ts';
import {
  anchorDescription,
  createId,
  deduplicateIds,
  extractSemester,
  guessDegree,
  optimizeLabel,
  type Timetable,
} from '../scripts/timetableScraper.ts';

vi.spyOn(console, 'error').mockImplementation(() => undefined);

describe('extractSemester', () => {
  it('reads the conventions of the faculties', () => {
    expect(extractSemester('Angewandte Informatik - 1. Semester', '')).toBe(1);
    expect(extractSemester('2. Fachsemester Smart Vehicle Systems', '')).toBe(
      2,
    );
    expect(
      extractSemester(
        '',
        's/wp/WS202627/Bachelor%20Soziale%20Arbeit_3_3.%20Sem.html',
      ),
    ).toBe(3);
    expect(extractSemester('', 'e/semester/E-EIT-GS-Sem1.html')).toBe(1);
    expect(
      extractSemester(
        'BM-WiSe2026 (PO2018) - BM4a',
        'm/sem/BM4a%20(PO2018).html',
      ),
    ).toBe(4);
    expect(extractSemester('', 'h/lvp/wp/h_stdgrp_soa_2.html')).toBe(2);
    expect(
      extractSemester('Wahlpflichtangebot (WPF MIG) 5. und höhere Sem.', ''),
    ).toBe('WPF');
  });

  it('never reads years as semesters', () => {
    expect(extractSemester('IMES Teilzeit 2018', '')).toBeUndefined();
    expect(
      extractSemester('MSE-WiSe2026 - MSE', 'm/sem/MSE.html'),
    ).toBeUndefined();
    expect(
      extractSemester('Wasser- und Bodenmanagement - 20. Sem', ''),
    ).toBeUndefined();
  });

  it('keeps the semester of every URL SplusEins published since 2020', () => {
    // `extracted` is what the parser returned when the fixture was written
    const [, ...rows] = parse(fixture('url_semesters.csv'));
    const changed = rows.filter(
      ([path = '', , extracted]) =>
        String(extractSemester('', path) ?? '') !== extracted,
    );
    expect(changed).toEqual([]);
  });
});

describe('optimizeLabel', () => {
  it('removes the semester', () => {
    expect(optimizeLabel('Bauingenieurwesen - 1. Semester', false)).toBe(
      'Bauingenieurwesen',
    );
    expect(
      optimizeLabel('5. Semester - PO 2018 - 5. Semester - Handel', false),
    ).toBe('PO 2018 - Handel');
    expect(optimizeLabel('Umwelttechnik - 3. - 4.  Semester', false)).toBe(
      'Umwelttechnik',
    );
    expect(optimizeLabel('WI_4_4. Sem..csv', false)).toBe('WI');
    expect(
      optimizeLabel('2 Fahrzeugtechnik - Elektromobilität →', false, 2),
    ).toBe('Fahrzeugtechnik - Elektromobilität');
    expect(
      optimizeLabel('Präventive Soziale Arbeit - Schwerpunkt 1', false, 1),
    ).toBe('Präventive Soziale Arbeit - Schwerpunkt 1');
  });

  it('removes degrees and terms', () => {
    expect(optimizeLabel('Bachelor of Science Informatik', false)).toBe(
      'Informatik',
    );
    expect(optimizeLabel('BM-WiSe2026 (PO2018) - BM4a', false)).toBe(
      'BM (PO2018) - BM4a',
    );
    expect(optimizeLabel('Handel - WiSe 21/22', false)).toBe('Handel');
  });

  it('uses the shorthand if the faculty has one', () => {
    expect(
      optimizeLabel('Energie- und Gebäudetechnik ( EGT / EGTiP ) - TGA', true),
    ).toBe('EGT / EGTiP - TGA');
    expect(optimizeLabel('Vertiefung CE (PO18)', true)).toBe(
      'Vertiefung CE (PO18)',
    );
  });
});

describe('createId', () => {
  const id = (name: string) =>
    createId(`e/semester/${name}.html`, 'e', 'ws', 1);

  it('makes short ids of the URL', () => {
    expect(id('eit.')).toBe('e_eit_1_ws');
    expect(id('RPP_1_1. Sem')).toBe('e_rpp_1_ws');
    expect(id('E-eit')).toBe('e_eit_1_ws');
    expect(id('b-.-eit')).toBe('e_b_eit_1_ws');
    expect(id('PSA_M_1. Semester_Schwerpunkt')).toBe(
      'e_psa_m_schwerpunkt_1_ws',
    );
  });
});

describe('guessDegree', () => {
  it('detects masters', () => {
    expect(guessDegree('', 'e/semester/b_stgrp_ma_glob_1.html')).toBe('Master');
    expect(guessDegree('MSE-WiSe2026 - MSE', 'm/sem/MSE.html')).toBe('Master');
  });
});

describe('anchorDescription', () => {
  it('uses the title if the link text is only the semester', () => {
    expect(
      anchorDescription('4. Sem.', 'Stundenplan 4. Semester EIT(iP) AT'),
    ).toBe('4. Semester EIT(iP) AT');
    for (const text of ['4', 'Sem 4', '4. Fachsem.', '']) {
      expect(anchorDescription(text, 'Stundenplan EIT AT')).toBe('EIT AT');
    }
    expect(
      anchorDescription('EITiP', 'Stundenplan Grundstudium 1. Sem EITiP'),
    ).toBe('EITiP');
    expect(anchorDescription('4. Sem.', undefined)).toBe('4. Sem.');
  });
});

describe('deduplicateIds', () => {
  const ids = (...paths: [string, string][]) => {
    const tables = paths.map(
      ([id, timetablePath]) => ({ id, timetablePath }) as Timetable,
    );
    deduplicateIds(tables);
    return tables.map(({ id }) => id);
  };

  it('counts up by URL, never taking the id of another plan', () => {
    expect(
      ids(['v_1', 'b.html'], ['v_1', 'a.html'], ['v_1', 'c.html']),
    ).toEqual(['v_1_2', 'v_1', 'v_1_3']);
    expect(
      ids(['v_1', 'a.html'], ['v_1', 'b.html'], ['v_1_2', 'c.html']),
    ).toEqual(['v_1', 'v_1_2', 'v_1_2_2']);
  });
});
