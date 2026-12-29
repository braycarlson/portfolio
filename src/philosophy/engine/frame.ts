export async function wait_for_frame(): Promise<number> {
    return new Promise((resolve) => { requestAnimationFrame(resolve); });
}

export async function wait_for_paint(): Promise<void> {
    await wait_for_frame();
    await wait_for_turn();
}

export async function wait_for_turn(): Promise<void> {
    return new Promise((resolve) => { setTimeout(resolve); });
}
