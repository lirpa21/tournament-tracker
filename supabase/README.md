# Database Migrations

## Cấu trúc

```
supabase/
├── schema.sql              ← Full schema hiện tại (reference, dùng cho setup mới)
├── migrations/             ← Thay đổi tăng dần, đánh số thứ tự
│   └── NNNN_description.sql
└── legacy/                 ← Migration cũ (đã gộp vào schema.sql)
    └── migration_*.sql
```

## Setup database mới

Chạy `schema.sql` trong **Supabase SQL Editor** để tạo toàn bộ schema từ đầu.

## Thêm thay đổi mới

1. Tạo file mới trong `migrations/` với format: `NNNN_description.sql`
   - `NNNN` là số thứ tự tăng dần (0001, 0002, ...)
   - Ví dụ: `0001_add_user_avatar.sql`
2. Chạy file đó trong Supabase SQL Editor
3. **Cập nhật `schema.sql`** để phản ánh thay đổi

## Quy tắc

- **Không sửa** `schema.sql` mà không tạo migration tương ứng
- **Không sửa** file migration đã chạy trên production
- Mỗi migration phải **idempotent** (dùng `IF NOT EXISTS`, `CREATE OR REPLACE`)
- Thêm comment mô tả mục đích ở đầu mỗi file migration
