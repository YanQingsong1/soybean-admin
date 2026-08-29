const fs = require("fs");
const f = "c:/Users/admin/PycharmProjects/soybean-admin-nestjs/frontend/src/locales/langs/zh-cn.ts";
let c = fs.readFileSync(f, "utf8");
const old = '    "student_new-student-entry": ' + "'" + '入职' + "'" + ',';
const add = '    "student_development-profile": ' + "'" + '发展档案' + "'" + ',';
if (!c.includes(add)) {
  c = c.replace(old, old + "\n" + add);
  fs.writeFileSync(f, c, "utf8");
  console.log("added");
} else {
  console.log("already exists");
}