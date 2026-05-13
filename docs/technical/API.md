# API updates (merge/split/loyalty)

## Public table label (QR khách)

- `GET /api/public/table/:merchantId/:tableNumber`
  - Trả về nhãn hiển thị cho UI khách.
  - Nếu có phiên `table_sessions` **active** cho bàn đó với `parent_table_number` (bàn đã ghép vào bàn chính):
    - `displayName`: dạng `Bàn {master} (ghép Bàn {slave})` (số bàn hiển thị không có leading zero).
    - `isMerged`: `true`
    - `parentTableNumber`: mã bàn chính (đã pad, ví dụ `01`)
    - `scannedTableNumber`: mã bàn trên URL/QR (đã pad)
  - Nếu không ghép: `displayName` là `Bàn {n}`, `isMerged`: `false`, `parentTableNumber`: `null`.

## Order note normalization

- `POST /api/orders` now accepts order-level aliases: `note`, `notes`, `customerNote`.
- Item-level note is normalized from `item.note` / `item.notes`.
- Order item responses expose both keys in transition period:
  - `note` (canonical)
  - `notes` (backward-compatible)

## Merge / split tables and bills

- `POST /api/orders/tables/merge`
  - Body: `{ masterTableNumber: string, sourceTableNumbers: string[] }`
  - Behavior:
    - Sets source table active sessions to parent of `masterTableNumber`.
    - Routes active source orders into master table.
    - Unifies `bill_group_id` for active orders in the merged group.

- `POST /api/orders/tables/split`
  - Body: `{ masterTableNumber: string, sourceTableNumber: string }`
  - Behavior:
    - Removes parent link from source active session.
    - Restores merged active orders that came from the source table.

- `POST /api/orders/bills/merge`
  - Body: `{ targetOrderId: number, sourceOrderIds: number[] }`
  - Behavior:
    - Marks source bills as merged into target bill.
    - Unifies bill group.

- `POST /api/orders/bills/split-items`
  - Body: `{ sourceOrderId: number, itemIds: number[], newTableNumber?: string }`
  - Behavior:
    - Creates a new order.
    - Moves selected `order_items` to new order.
    - Recomputes totals of source and new order.

- `GET /api/orders/bills/table/:tableNumber`
  - Returns active bill details and grouping info for table-level UI.

## Loyalty points

- Points are auto-added when an order transitions to `paid`.
- Rule (current default): `floor(total_price / 1000)` points.
- `GET /api/orders/loyalty/account/:phone`
  - Returns current points for merchant + customer phone.
- `GET /api/orders/loyalty/transactions/:phone?limit=50`
  - Returns loyalty history entries.
