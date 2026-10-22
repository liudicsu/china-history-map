SPDX-License-Identifier: CC-BY-SA-4.0

# eras 数据包许可

本目录（`public/data/eras/`）发布的纪年数据（年号、帝王纪年、月表及构建期派生的事件 JDN/公历日期）以
**知识共享 署名—相同方式共享 4.0 国际（CC BY-SA 4.0）** 发布：https://creativecommons.org/licenses/by-sa/4.0/

## 署名

- 来源：**DDBC 時間規範資料庫**（Time Authority Database），**法鼓文理學院**（Dharma Drum Institute of Liberal Arts, DILA）
  佛學數位典藏組（Digital Dharma Buddhist Collection）。
- 上游：https://github.com/DILA-edu/Authority-Databases （`authority_time/`），
  所用提交：`ff797ea05708759c3b06c750a74fd0b5cff3fa04`（`authority_time/` 的最新一次改动，2020-03-04；
  2026-10-22 核对时仓库 master 为 `a8272f74ad016d8db067669cd6d87b44abba865a`，该目录未再改动）。
- 原许可：**CC BY-SA 3.0 Unported**，https://creativecommons.org/licenses/by-sa/3.0/
  （见上游 `COPYING.rst`；官网下载页 https://authority.dila.edu.tw/docs/open_content/download.php 标为 CC BY-SA 2.5 TW）。

## 已修改

本包不是上游数据的原样副本，而是改编作品：从上游 **SQL 转储**（不是 XML 或表格；`authority_time/SQL/authority_time_chinese.sql`）中抽取年号、
帝王、朝代与月表字段，**全部导入、不按年代筛选**：DDBC 所收全部 923 个年号（含无年号的帝王纪年条目）均进入本包，不是 907–1279 的子集（上游另有 2 个条目缺名称记录〔t_era 798、1231〕，暂未导入，构建时逐条警告）
（本项目时间轴自商代起），剔除上游标为追记（prolepsis，status=P）的月份行，名称转为简体，统一为本项目的历史纪年整数与 JDN 表示，
并依 `data-src/eras/overrides.yaml`、`data-src/eras/claims.yaml` 所列公版原典作人工校勘、并列多说，据月表计算事件日期。
改编部分依 CC BY-SA 3.0 第 4(b) 条以更高版本 CC BY-SA 4.0 发布（DATA §1.2、§13 L11）。

以上兼容性结论是本项目对许可文本的解读，未经律师确认，不构成法律意见。
