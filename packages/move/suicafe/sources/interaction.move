/// Sui Cafe — module Move (Testnet): bộ đếm shared + sự kiện `PingEvent`.
/// Dùng làm lớp on-chain minh chứng / audit; điểm tích & đơn vẫn do backend quản lý.
module suicafe::interaction;

use sui::event;

/// Shared object: được tạo một lần khi publish package (`init`).
public struct InteractionLog has key, store {
    id: UID,
    count: u64,
}

/// Sự kiện tra cứu trên Suiscan (theo package / module).
public struct PingEvent has copy, drop {
    sender: address,
    merchant_tag: vector<u8>,
    seq: u64,
}

fun init(ctx: &mut TxContext) {
    let log = InteractionLog {
        id: object::new(ctx),
        count: 0,
    };
    transfer::public_share_object(log);
}

/// Ghi nhận ping từ ví người gọi. `merchant_tag`: ví dụ UTF-8 bytes của slug quán.
entry fun ping(log: &mut InteractionLog, merchant_tag: vector<u8>, ctx: &TxContext) {
    let sender = ctx.sender();
    log.count = log.count + 1;
    event::emit(PingEvent {
        sender,
        merchant_tag,
        seq: log.count,
    });
}
