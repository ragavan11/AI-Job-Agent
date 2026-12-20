from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from scripts.setup import FILES, ROOT, configure


class SetupTests(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for name in FILES:
            path = self.root / (name + ".example")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes((ROOT / (name + ".example")).read_bytes())

    def snapshot(self):
        return [(self.root / name).read_bytes() for name in FILES]

    def test_recover_each_file(self):
        self.assertEqual(configure(self.root), 3)
        original = self.snapshot()
        for name in FILES:
            (self.root / name).unlink()
            self.assertEqual(configure(self.root), 1)
            self.assertEqual(self.snapshot(), original)
        self.assertEqual(configure(self.root), 0)

    def test_preserve_existing_settings(self):
        (self.root / ".env").write_text('export API_AUTH_TOKEN="existing-token" # local\n')
        (self.root / "backend/.env").write_text('EXTRA=unchanged')
        configure(self.root)
        self.assertEqual((self.root / "backend/.env").read_text(),
                         "EXTRA=unchanged\nAPI_AUTH_TOKEN=existing-token\n")
        self.assertIn("NEXT_PUBLIC_API_TOKEN=existing-token", (self.root / "frontend/.env.local").read_text())

    def test_conflict_is_non_destructive(self):
        configure(self.root)
        (self.root / "backend/.env").write_text("API_AUTH_TOKEN=different\n")
        original = self.snapshot()
        with self.assertRaisesRegex(ValueError, "mismatch"):
            configure(self.root)
        self.assertEqual(self.snapshot(), original)
