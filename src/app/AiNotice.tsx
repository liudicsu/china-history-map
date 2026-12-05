export function AiNotice() {
  return (
    <footer data-testid="ai-notice" role="contentinfo" className="ai-notice">
      {
        '本站文字内容由 AI 生成，已按所列出处核对，仍可能有误。这是个人学习用地图，不是官方审定地图（未送审、无审图号）。疆域等主要依据谭其骧《中国历史地图集》与 CHGIS 等整理；底图署名见地图角。不能据此宣称上游许可或授权已清。'
      }
    </footer>
  );
}

export default AiNotice;
