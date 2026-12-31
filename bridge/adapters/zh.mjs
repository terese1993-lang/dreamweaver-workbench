export default {
  url: 'https://zhuanlan.zhihu.com/write',
  login: 'https://www.zhihu.com/signin',
  title: 'textarea[placeholder*="标题"],input[placeholder*="标题"]',
  body: '.PostEditor [contenteditable="true"],.public-DraftEditor-content[contenteditable="true"],.ProseMirror[contenteditable="true"]',
  upload: 'input[type=file][accept*="image"]',
  preview: '.PostEditor img,.public-DraftEditor-content img,.ProseMirror img',
}
