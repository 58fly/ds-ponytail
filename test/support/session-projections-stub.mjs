/**
 * 0.3.0 的 SystemPrompt 多了硬依赖 sessionProjections（Service.init 里调
 * this.ctx.sessionProjections.register）。测试宿主只关心 section 装配，不关心
 * 会话投影的持久化，所以给一个最小桩就够——并且顺手兼容 0.2.2：那个版本没有
 * 这个依赖，多 provide 一个没人用的服务完全无害。
 *
 * register 返回的 handle 要有 stateOf(session)：assemble() 在 context.session
 * 存在时会读它；测试里的 assemble(undefined) 不读，但带上它可避免将来加测试踩坑。
 */
export function installSessionProjectionsStub(ctx) {
  ctx.provide('sessionProjections', {
    name: 'sessionProjections',
    async register(definition) {
      return {
        name: definition?.key ?? 'session-projections',
        stateOf() {
          return { sections: [], complete: false, needsRebuild: false };
        },
      };
    },
  });
}
