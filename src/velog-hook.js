// velog 페이지 안(MAIN world)에서 실행된다. velog 요청 형식에 대한 지식은 전부 이 파일에만 둔다.
// velog가 API를 바꾸면 이 파일만 고치면 된다.
//
// 여기서는 velog에서 출간·수정·삭제가 성공했다는 사실과 글 id만 알린다.
// 같은 페이지의 다른 스크립트도 이 메시지를 흉내 낼 수 있으므로, 확장은 글 내용을 믿지 않고
// velog 서버에서 직접 다시 받아 확인한다.
(() => {
  const GRAPHQL = 'https://v3.velog.io/graphql'; // 출간·수정
  const POST = /^https:\/\/v3\.velog\.io\/api\/posts\/v3\/([^/?#]+)$/; // 삭제: DELETE
  const originalFetch = window.fetch;
  const send = (msg) => window.postMessage({ source: 'bloghub', ...msg }, location.origin);

  window.fetch = async function (input, init) {
    const response = await originalFetch.apply(this, arguments);
    try {
      const url = String(input instanceof Request ? input.url : input);
      const removed = init?.method === 'DELETE' && response.ok && url.match(POST)?.[1];
      if (removed) send({ op: 'remove', id: decodeURIComponent(removed) });
      if (url !== GRAPHQL || typeof init?.body !== 'string') return response;
      const { query, variables } = JSON.parse(init.body);
      // 임시저장은 커밋하지 않는다
      if (!/\b(writePost|editPost)\b/.test(query) || variables?.input?.is_temp) return response;
    } catch {
      return response; // 가로채기에서 무슨 일이 생겨도 velog 동작은 막지 않는다
    }
    try {
      // velog가 응답을 읽은 뒤 요청을 끊으면 복사본도 끊길 수 있어, 넘기기 전에 먼저 다 읽어 둔다.
      const { data } = await response.clone().json();
      const id = (data?.writePost ?? data?.editPost)?.id;
      if (id) send({ op: 'publish', id }); // 없으면 velog 쪽에서 실패한 요청이라 velog가 직접 알려 준다
    } catch (e) {
      send({ op: 'publish', error: e.message });
    }
    return response;
  };
})();
