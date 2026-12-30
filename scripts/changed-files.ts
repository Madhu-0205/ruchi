import { execSync } from "child_process";
import fs from "fs";
const files = execSync("git diff --name-only", {encoding:"utf8"}).trim().split("\n");
const untracked = execSync("git ls-files --others --exclude-standard", {encoding:"utf8"}).trim().split("\n").filter(Boolean);
const all = [...new Set([...files,...untracked])];
fs.writeFileSync("recipe-import/recommendation-v3.2.4/changed-files.json", JSON.stringify({files:all},null,2));
console.log(JSON.stringify({count:all.length},null,2));
