# vberAI · Cocos MCP

[简体中文](../README.md) · [English](../README.EN.md)

使用 `tools/list` 查看当前项目启用的工具和参数。下表列出完整目录，点击工具名可查看对应的实现。

Use `tools/list` for the enabled tools and their input schemas. Each tool name below links to its implementation.

| Tool | Group | Inputs |
| --- | --- | ---: |
| [`cocos_scene`](../source/tools/cocos/handlers/scene-handler.ts) | 场景 · Scenes | 7 |
| [`cocos_node`](../source/tools/cocos/handlers/node-handler.ts) | 节点 · Nodes | 9 |
| [`cocos_component`](../source/tools/cocos/handlers/component-handler.ts) | 组件 · Components | 7 |
| [`cocos_prefab`](../source/tools/cocos/handlers/prefab-handler.ts) | 预制体 · Prefabs | 13 |
| [`cocos_asset`](../source/tools/cocos/handlers/asset-handler.ts) | 资源 · Assets | 18 |
| [`cocos_editor`](../source/tools/cocos/handlers/editor-handler.ts) | 编辑器 · Editor | 10 |
| [`cocos_view`](../source/tools/cocos/handlers/view-handler.ts) | 视图 · Viewport | 5 |
| [`cocos_composite`](../source/tools/cocos/handlers/composite-handler.ts) | 批量操作 · Batch operations | 24 |
| [`cocos_knowledge`](../source/tools/cocos/handlers/knowledge-handler.ts) | 知识库 · Knowledge | 7 |
| [`cocos_validate`](../source/tools/cocos/handlers/validate-handler.ts) | 检查 · Validation | 3 |
| [`cocos_template`](../source/tools/cocos/handlers/template-handler.ts) | 模板 · Templates | 2 |
| [`cocos_capture`](../source/tools/cocos/handlers/capture-handler.ts) | 快照与截图 · Capture | 3 |
| [`cocos_builder`](../source/tools/cocos/handlers/builder-handler.ts) | 层级构建 · Hierarchy builder | 1 |
| [`cocos_animation`](../source/tools/cocos/handlers/animation-handler.ts) | 动画 · Animation | 14 |
| [`cocos_spine`](../source/tools/cocos/handlers/spine-handler.ts) | Spine | 6 |
| [`cocos_label`](../source/tools/cocos/handlers/font-handler.ts) | 文本与字体 · Labels and fonts | 9 |

## cocos_scene

**`action`** · 场景 · Scenes

`get_info` · `hierarchy` · `list` · `open` · `save` · `create` · `is_ready`

## cocos_node

**`action`** · 节点 · Nodes

`find` · `info` · `list` · `tree` · `create` · `delete` · `modify` · `move` · `duplicate`

## cocos_component

**`action`** · 组件 · Components

`add` · `remove` · `list` · `info` · `set_property` · `click_event` · `batch_click_event`

## cocos_prefab

**`action`** · 预制体 · Prefabs

`create` · `list` · `info` · `validate` · `instantiate` · `unlink` · `apply` · `revert` · `delete` · `edit_enter` · `edit_save` · `edit_exit` · `edit_test`

## cocos_asset

**`action`** · 资源 · Assets

`query_info` · `search` · `find_by_name` · `create` · `copy` · `move` · `delete` · `save` · `reimport` · `set_image_import_type` · `set_image_sprite_frame` · `import` · `import_folder` · `refresh` · `query_path` · `query_uuid` · `query_url` · `set_sprite_border`

## cocos_editor

**`action`** · 编辑器 · Editor

`project_info` · `project_settings` · `run` · `stop` · `refresh_preview` · `console_logs` · `console_clear` · `mcp_log_read` · `mcp_log_clear` · `editor_info`

## cocos_view

**`action`** · 视图 · Viewport

`gizmo_tool` · `gizmo_tool_query` · `camera_focus` · `camera_reset` · `status`

## cocos_composite

**`action`** · 批量操作 · Batch operations

`create_button` · `create_label` · `create_image` · `setup_widget` · `batch` · `batch_create_button` · `batch_create_label` · `batch_create_image` · `create_toggle` · `create_slider` · `create_progressbar` · `create_editbox` · `create_scrollview` · `create_pageview` · `create_richtext` · `create_layout` · `create_mask` · `create_graphics` · `create_spine` · `create_togglecontainer` · `batch_create_toggle` · `batch_create_slider` · `batch_create_progressbar` · `batch_create_editbox`

## cocos_knowledge

**`action`** · 知识库 · Knowledge

`component_properties` · `ui_design_rules` · `layout_patterns` · `widget_strategy` · `node_structure` · `best_practices` · `tool_guide`

## cocos_validate

**`action`** · 检查 · Validation

`layout` · `references` · `hierarchy`

## cocos_template

**`action`** · 模板 · Templates

`list` · `apply`

## cocos_capture

**`action`** · 快照与截图 · Capture

`scene_snapshot` · `node_snapshot` · `screenshot`

## cocos_builder

**`action`** · 层级构建 · Hierarchy builder

`build`

## cocos_animation

**`action`** · 动画 · Animation

`query_clips` · `query_clip_info` · `query_state` · `play` · `pause` · `resume` · `stop` · `change_sample` · `change_speed` · `change_wrap_mode` · `create_clip` · `batch_file` · `preset_list` · `preset`

## cocos_spine

**`action`** · Spine

`info` · `list_animations` · `list_skins` · `set_animation` · `set_skin` · `set_property`

## cocos_label

**`action`** · 文本与字体 · Labels and fonts

`info` · `list` · `set_text` · `set_font` · `set_style` · `set_outline` · `set_shadow` · `batch_set_font` · `batch_set_style`
