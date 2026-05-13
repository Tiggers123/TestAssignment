# EdVISORY Backend Assignment

โปรเจกต์นี้เป็น Backend API สำหรับ บันทึกรายรับ/รายจ่าย ใช้งานผ่าน REST API โดยออกแบบให้ข้อมูลของแต่ละผู้ใช้แยกจากกันชัดเจน

## Project นี้ทำอะไร
- จัดการบัญชี เช่น เงินสด  ธนาคาร  e-wallet
- จัดการหมวดหมู่ แยก `INCOME` และ `EXPENSE`
- บันทึกการซื้อขาย พร้อม note และแนบสลิป 
- สรุปยอด ได้ตามรายวัน/รายเดือน/รายปี/ช่วงเวลา พร้อม filter
- import/export ข้อมูล เป็น JSON/CSV/Excel

## แนวคิด
- แต่ละ user จะเห็นเฉพาะข้อมูลของตัวเอง ทั้ง account, category และ transaction ต่างผูกกับ user ที่ login เสมอ
ส่วน transaction นั้นเชื่อมกับ account โดยตรง ถ้าบันทึกรายจ่าย balance ของ account จะลดลงให้อัตโนมัติ และถ้าแก้ไขหรือลบ transaction ทีหลัง ตัวเลขก็จะถูกปรับกลับให้ถูกต้องด้วยaccount กับ category ใช้ soft delete เพราะถ้าลบจริงแล้ว transaction เก่าที่อ้างอิงอยู่จะพัง

## Tech Stack
- Node.js + TypeScript
- Express
- Prisma + PostgreSQL
- Joi (validation)
- Multer (upload)
- ExcelJS (Excel)
- json2csv + csv-parse (CSV)

## สิ่งที่พัฒนาแล้ว
- Auth: register/login + sessions + logout + logout-all (จำ device ผ่าน `deviceName`)
- Accounts: CRUD 
- Categories: CRUD  + แยก `INCOME/EXPENSE`
- Transactions: CRUD + note + slip + filter + pagination (10/20/50/100)
- Summary: daily/monthly/yearly/range + export summary เป็น JSON/CSV/Excel
- Import/Export transactions: JSON/CSV/Excel
- translator: ไทย/อังกฤษ
- Dockerfile + .dockerignore

## สิ่งที่อยากพัฒนาต่อ (Future)
- Google Sheet import/export ว่าจะทำแต่แอบมันเหมือนตัองใช้พวก api key ของ google ด้วย
- ปรับมาตรฐาน error response ให้สม่ำเสมอทุก endpoint

## Getting Started

### 1) ติดตั้ง dependencies
```bash
npm install
```

### 2) ตั้งค่า `.env`
ตัวอย่าง:
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/db_edvisory?schema=public"
PORT=3000
```

### 3) Migrate + Generate Prisma
```bash
npm run prisma:migrate
npm run prisma:generate
```

### 4) รันโปรเจกต์
```bash
npm run dev
```

## Authentication
ทุก endpoint ที่ต้อง login ให้ส่ง header:
```txt
Authorization: Bearer <token>
```
(ได้ token จาก `POST /auth/login`)

## API (สรุปเส้นหลัก)
Base URL: `http://localhost:3000`

### Auth (`/auth`)
- `POST /auth/register`
- `POST /auth/login` (optional: `deviceName`)
- `GET /auth/me`
- `GET /auth/sessions`
- `POST /auth/logout`
- `POST /auth/logout-all`

### Accounts (`/accounts`)
- `POST /accounts`
- `GET /accounts`
- `GET /accounts/:id`
- `PUT /accounts/:id`
- `DELETE /accounts/:id`

### Categories (`/categories`)
- `POST /categories`
- `GET /categories`
- `GET /categories/:id`
- `PUT /categories/:id`
- `DELETE /categories/:id`

### Transactions (`/transactions`)
- `POST /transactions`
- `GET /transactions` (filter + pagination)
- `GET /transactions/:id`
- `PUT /transactions/:id`
- `DELETE /transactions/:id`

### Slip
- `POST /transactions/:transactionId/slip` (multipart/form-data, field `slip`)
- `GET /uploads/...` (serve static)

### Summary (`/summary`)
- `GET /summary?period=daily|monthly|yearly|range&...`

### Budget / Daily Allowance
- `POST /monthly-budgets`
- `GET /monthly-budgets`
- `GET /daily-allowance?month=...&year=...&mode=income-expense|budget`

### Import / Export
Transactions:
- `GET /export/json`
- `GET /export/csv`
- `GET /export/excel`
- `POST /import/json` (multipart/form-data, field `file`)
- `POST /import/csv` (multipart/form-data, field `file`)
- `POST /import/excel` (multipart/form-data, field `file`)

Summary export:
- `GET /summary/export/json`
- `GET /summary/export/csv`
- `GET /summary/export/excel`

## Smoke Test
สคริปต์นี้จะ start server (พอร์ต `3010`) แล้วเรียก API หลัก ๆ ให้ครบ flow
```bash
node scripts/smoke.mjs
```
หมายเหตุ: จะมีการสร้างข้อมูลทดสอบลง DB ตาม `.env`

## Database Script 
ถ้าบริษัทต้องสร้าง DB/ตารางเองแบบไม่ให้ระบบสร้างอัตโนมัติ สามารถใช้ไฟล์ `prisma/schema.sql` ได้ (เป็น SQL สำหรับสร้าง schema + tables ทั้งหมดจาก `prisma/schema.prisma`)

ตัวอย่าง (PostgreSQL):
```sql
CREATE DATABASE db_edvisory;
```
แล้วค่อยรัน `prisma/schema.sql` ใน database ที่สร้างไว้

