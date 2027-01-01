"""Offline tests of the matching rules: python3 -m unittest tests/medicine_reference_test.py. Needs numpy."""

import importlib.util
import unittest
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("reference", Path(__file__).parents[1] / "scripts" / "medicine-reference.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class Units(unittest.TestCase):
    def test_content_is_part_of_the_unit(self):
        self.assertEqual(m.unit_of("Frasco", 100, "ML"), "FRASCO 100 ML")
        self.assertEqual(m.unit_of("Frasco", 0.1, "L"), "FRASCO 100 ML")
        self.assertEqual(m.unit_of("Comprimido", 0, None), "COMPRIMIDO")

    def test_a_box_or_an_unknown_size_is_never_compared(self):
        self.assertIsNone(m.unit_of("Caixa", 30, "UN"))
        self.assertIsNone(m.unit_of("Frasco", 0, None))
        self.assertIsNone(m.unit_of("", 0, None))

    def test_name_and_unit_must_agree(self):
        self.assertTrue(m.safe("LOSARTANA POTÁSSICA, DOSAGEM: 50 MG", "COMPRIMIDO"))
        self.assertFalse(m.safe("HALOPERIDOL, CONCENTRAÇÃO: 5 MG/ML, TIPO USO: SOLUÇÃO INJETÁVEL", "COMPRIMIDO"))
        self.assertFalse(m.safe("LIDOCAÍNA CLORIDRATO, DOSAGEM: 2% , APRESENTAÇÃO: INJETÁVEL", "FRASCO-AMPOLA"))
        self.assertTrue(m.safe("MEROPENEM, DOSAGEM: 1 G , APRESENTAÇÃO: DILUENTE CLORETO DE SÓDIO 0,9%", "FRASCO-AMPOLA"))


class Strengths(unittest.TestCase):
    def test_the_same_strength_in_other_words(self):
        self.assertEqual(m.strength("LEVOTIROXINA, 25 MCG"), m.strength("0,025 MG COM"))
        self.assertEqual(m.strength("METFORMINA, 1 G"), m.strength("1000 MG COM REV"))
        self.assertIn(m.strength("20 MG/ML SOL INJ"), m.same_strength("LIDOCAÍNA, DOSAGEM: 2%", "FRASCO 20 ML"))

    def test_other_strengths_stay_apart(self):
        self.assertNotEqual(m.strength("LOSARTANA, 50 MG"), m.strength("LOSARTANA, 50 MG + 12,5 MG"))
        self.assertNotEqual(m.strength("DIPIRONA, 500 MG"), m.strength("DIPIRONA, 500 MG/ML"))
        self.assertNotEqual(m.special("850 MG COM LIB PROL"), m.special("850 MG COM REV"))

    def test_units_in_a_box(self):
        self.assertEqual(m.units_in_box("50 MG COM REV CT BL AL PLAS X 30", "COMPRIMIDO"), 30)
        self.assertEqual(m.units_in_box("50 MG/ML SOL INJ CT 100 AMP VD TRANS X 5 ML", "AMPOLA 5 ML"), 100)
        self.assertIsNone(m.units_in_box("50 MG/ML SOL INJ CT 100 AMP VD TRANS X 5 ML", "AMPOLA 10 ML"))
        self.assertIsNone(m.units_in_box("50 MG COM REV CT BL AL PLAS X 30", "FRASCO 100 ML"))

    def test_boxes_written_in_other_ways(self):
        for text, unit, count in (
            ("100 MG CAP DURA CT 50 BL AL PLAS TRANS X 05", "CAPSULA", 250),
            ("5 MG COM CX 25 BL AL PLAS TRANS X 20", "COMPRIMIDO", 500),
            ("500 MG CAP DURA CX 50 BL AL PLAS TRANS X 350", "CAPSULA", 350),
            ("5 MG/ML SOL INJ CX 40 EST X AMP VD TRANS X 4 ML (EMB. HOSP.)", "AMPOLA 4 ML", 40),
            ("0,0785 MG/ML + 2,5 MG/ML SOL INJ CX 50 AMP VD AMB X 2 ML", "AMPOLA 2 ML", 50),
            ("1 MG/ML SOL INFUS IV CX 60 ENVOL BOLS PLAS PES/PE/PP TRANS SIST FECH X 100 ML", "BOLSA 100 ML", 60),
            ("2 G GRAN REV OR LIB PROL CT ENV AL PLAS PE X 15", "ENVELOPE", 15),
            ("0,1 MG/ML SOL INJ CT 5 AMP VD AMB X 5 ML", "AMPOLA 5 ML", 5),
            ("0,5 MG/ML SOL INJ SC CT SER PREENC VD TRANS X 0,5 ML", "SERINGA 0,5 ML", 1),
            ("100 MCG SUS AER INAL OR CT TB AL FR X 200 ACION + INA", "FRASCO 200 DOSES", 1),
        ):
            self.assertEqual(m.units_in_box(text, unit), count, text)


class Reference(unittest.TestCase):
    def rows(self, buyers, each=1, price=lambda b, q: 1.0):
        rng = np.random.default_rng(0)
        made = []
        for b in range(buyers):
            for k in range(each):
                q = float(10 ** rng.uniform(1, 5))
                made.append({"source": "C", "thing": (1, "COMPRIMIDO"), "name": "X, 1 MG", "day": 100 + k, "seen": 101 + k, "price": price(b, q), "amount": q,
                             "buyer": str(b), "state": "SP", "level": "M", "register": True, "auction": True})
        return made

    def fit(self, rows):
        t = m.Table(rows)
        return m.reference(t, np.arange(len(rows)), m.FULL)[0], t

    def test_four_buyers_are_not_enough(self):
        self.assertEqual(len(self.fit(self.rows(4, 20))[0]), 0)
        self.assertEqual(len(self.fit(self.rows(5))[0]), 1)

    def test_a_buyer_with_many_rows_counts_once(self):
        rows = self.rows(9) + [r | {"buyer": "big", "price": 3.0, "seen": 200 + i} for i, r in enumerate(self.rows(1, 200))]
        found, _ = self.fit(rows)
        self.assertAlmostEqual(float(np.exp(next(iter(found.values()))["quartiles"][1])), 1.0, delta=0.05)

    def test_a_likely_unit_error_is_left_out(self):
        rows = self.rows(10) + [r | {"buyer": "box", "price": 30.0} for r in self.rows(1)]
        found, _ = self.fit(rows)
        self.assertEqual(next(iter(found.values()))["buyers"], 10)

    def test_repeats_in_both_sources_count_once(self):
        row = self.rows(1)[0] | {"id": "1", "purchase": "p", "city": "A", "supplier": "s"}
        kept, count = m.together([row], [row | {"source": "B", "purchase": "q", "buyer": "other", "day": 150}])
        self.assertEqual((len(kept), count["in both sources"]), (1, 1))


if __name__ == "__main__":
    unittest.main()
