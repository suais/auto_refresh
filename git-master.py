#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Git Master - 交互式 Git 配置管理工具
放置在项目根目录，可通过 `python git-master.py` 或 git 别名调用
"""

import os
import sys
import subprocess
import json
import re
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass, asdict
from datetime import datetime


# ==================== 配置区域 ====================

CONFIG_FILE = Path.home() / ".git-master-config.json"
VERSION = "2.0.0"


# ==================== 数据模型 ====================

@dataclass
class GitIdentity:
    """Git 身份信息"""
    name: str
    email: str
    description: str = ""
    created_at: str = ""
    
    def __post_init__(self):
        if not self.created_at:
            self.created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")


@dataclass
class RemoteRepo:
    """远程仓库信息"""
    name: str
    url: str
    type: str = "https"  # https/ssh
    branch: str = "main"
    is_default: bool = False


# ==================== 核心功能类 ====================

class GitCommandRunner:
    """Git 命令执行器"""
    
    @staticmethod
    def run(cmd: List[str], cwd: Optional[str] = None, check: bool = True) -> Tuple[int, str, str]:
        """执行 shell 命令"""
        try:
            result = subprocess.run(
                cmd, 
                cwd=cwd, 
                capture_output=True, 
                text=True,
                check=False
            )
            if check and result.returncode != 0 and result.stderr:
                return result.returncode, result.stdout, result.stderr
            return result.returncode, result.stdout, result.stderr
        except Exception as e:
            return -1, "", str(e)
    
    @classmethod
    def git(cls, args: List[str], cwd: Optional[str] = None) -> Tuple[bool, str]:
        """执行 git 命令"""
        code, out, err = cls.run(["git"] + args, cwd=cwd, check=False)
        if code != 0:
            return False, err.strip() or out.strip()
        return True, out.strip()


class GitConfigManager:
    """Git 配置管理器"""
    
    def __init__(self):
        self.config_path = CONFIG_FILE
        self.identities: List[GitIdentity] = []
        self.remotes: List[RemoteRepo] = []
        self.load_config()
    
    def load_config(self):
        """加载配置文件"""
        if self.config_path.exists():
            try:
                data = json.loads(self.config_path.read_text(encoding='utf-8'))
                self.identities = [GitIdentity(**i) for i in data.get("identities", [])]
                self.remotes = [RemoteRepo(**r) for r in data.get("remotes", [])]
            except Exception as e:
                print(f"⚠️  配置文件加载失败: {e}")
    
    def save_config(self):
        """保存配置文件"""
        data = {
            "identities": [asdict(i) for i in self.identities],
            "remotes": [asdict(r) for r in self.remotes],
            "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
        self.config_path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding='utf-8')
    
    # ========== 身份管理 ==========
    
    def add_identity(self, name: str, email: str, description: str = "") -> bool:
        """添加新身份"""
        # 检查是否已存在
        for identity in self.identities:
            if identity.name == name and identity.email == email:
                print(f"❌ 身份 '{name} <{email}>' 已存在")
                return False
        
        identity = GitIdentity(name=name, email=email, description=description)
        self.identities.append(identity)
        self.save_config()
        print(f"✅ 已添加身份: {name} <{email}>")
        return True
    
    def remove_identity(self, index: int) -> bool:
        """删除身份"""
        if 0 <= index < len(self.identities):
            removed = self.identities.pop(index)
            self.save_config()
            print(f"✅ 已删除身份: {removed.name}")
            return True
        print("❌ 无效的索引")
        return False
    
    def switch_identity(self, index: int, scope: str = "global") -> bool:
        """切换全局/本地身份"""
        if not (0 <= index < len(self.identities)):
            print("❌ 无效的索引")
            return False
        
        identity = self.identities[index]
        scope_flag = "--global" if scope == "global" else "--local"
        
        success1, _ = GitCommandRunner.git(["config", scope_flag, "user.name", identity.name])
        success2, _ = GitCommandRunner.git(["config", scope_flag, "user.email", identity.email])
        
        if success1 and success2:
            print(f"✅ 已切换至 [{scope}]: {identity.name} <{identity.email}>")
            return True
        print("❌ 切换失败")
        return False
    
    def list_identities(self):
        """列出所有身份"""
        if not self.identities:
            print("📭 暂无保存的身份")
            return
        
        # 获取当前全局配置
        _, current_name = GitCommandRunner.git(["config", "--global", "user.name"])
        _, current_email = GitCommandRunner.git(["config", "--global", "user.email"])
        
        print("\n" + "="*60)
        print(f"{'索引':<4} {'姓名':<15} {'邮箱':<25} {'状态':<6} {'描述'}")
        print("-"*60)
        
        for i, identity in enumerate(self.identities):
            is_active = (identity.name == current_name and identity.email == current_email)
            status = "🟢 当前" if is_active else "⚪"
            desc = identity.description[:15] + "..." if len(identity.description) > 15 else identity.description
            print(f"{i:<4} {identity.name:<15} {identity.email:<25} {status:<6} {desc}")
        print("="*60)
    
    # ========== 远程仓库管理 ==========
    
    def add_remote_config(self, name: str, url: str, repo_type: str = "https", branch: str = "main"):
        """添加远程仓库配置（非当前项目）"""
        for remote in self.remotes:
            if remote.name == name:
                print(f"❌ 远程配置 '{name}' 已存在")
                return False
        
        self.remotes.append(RemoteRepo(name, url, repo_type, branch))
        self.save_config()
        print(f"✅ 已添加远程配置: {name} -> {url}")
        return True
    
    def apply_remote_to_project(self, config_index: int) -> bool:
        """将保存的远程配置应用到当前项目"""
        if not (0 <= config_index < len(self.remotes)):
            print("❌ 无效的索引")
            return False
        
        repo = self.remotes[config_index]
        
        # 检查是否已存在
        success, output = GitCommandRunner.git(["remote", "get-url", repo.name])
        if success:
            print(f"⚠️  远程仓库 '{repo.name}' 已存在，更新 URL...")
            GitCommandRunner.git(["remote", "set-url", repo.name, repo.url])
        else:
            GitCommandRunner.git(["remote", "add", repo.name, repo.url])
        
        print(f"✅ 已添加远程仓库: {repo.name} -> {repo.url}")
        return True
    
    def list_saved_remotes(self):
        """列出保存的远程配置"""
        if not self.remotes:
            print("📭 暂无保存的远程配置")
            return
        
        print("\n" + "="*70)
        print(f"{'索引':<4} {'名称':<12} {'类型':<6} {'分支':<10} {'URL'}")
        print("-"*70)
        for i, r in enumerate(self.remotes):
            url = r.url[:35] + "..." if len(r.url) > 35 else r.url
            print(f"{i:<4} {r.name:<12} {r.type:<6} {r.branch:<10} {url}")
        print("="*70)


# ==================== 功能模块 ====================

class GitFeatureChecker:
    """Git 功能检测器"""
    
    @staticmethod
    def check_git_version() -> str:
        """检测 Git 版本"""
        success, output = GitCommandRunner.git(["--version"])
        if success:
            # 提取版本号
            match = re.search(r'git version (\d+\.\d+\.\d+)', output)
            if match:
                version = match.group(1)
                major, minor, patch = map(int, version.split('.'))
                
                # 版本评估
                if major < 2:
                    status = "🔴 版本过旧，建议升级"
                elif major == 2 and minor < 20:
                    status = "🟡 版本较旧，部分功能可能受限"
                else:
                    status = "🟢 版本正常"
                
                return f"Git 版本: {version} {status}"
        return "❌ 无法检测 Git 版本"
    
    @staticmethod
    def check_remote_versions():
        """检测远程仓库版本（获取最新提交）"""
        success, remotes = GitCommandRunner.git(["remote", "-v"])
        if not success or not remotes:
            print("❌ 当前目录不是 Git 仓库或没有远程仓库")
            return
        
        print("\n📡 远程仓库状态检测:")
        print("-" * 60)
        
        remote_names = set()
        for line in remotes.split('\n'):
            if line:
                remote_names.add(line.split()[0])
        
        for name in remote_names:
            print(f"\n🔹 远程仓库: {name}")
            
            # 获取 URL
            success, url = GitCommandRunner.git(["remote", "get-url", name])
            print(f"   URL: {url}")
            
            # 测试连接
            success, output = GitCommandRunner.git(["ls-remote", "--heads", name])
            if success:
                lines = output.strip().split('\n')
                print(f"   状态: 🟢 可连接")
                print(f"   分支数: {len(lines)}")
                
                # 显示最新提交
                if lines:
                    latest = lines[0].split()[0][:8]
                    print(f"   最新提交: {latest}...")
            else:
                print(f"   状态: 🔴 连接失败")
                print(f"   错误: {output[:50]}")
    
    @staticmethod
    def list_remotes_detailed():
        """详细列出远程仓库"""
        success, output = GitCommandRunner.git(["remote", "-v"])
        if not success:
            print("❌ 无法获取远程仓库信息")
            return
        
        if not output.strip():
            print("📭 暂无远程仓库")
            return
        
        print("\n" + "="*70)
        print(f"{'名称':<12} {'URL':<45} {'用途'}")
        print("-"*70)
        
        seen = set()
        for line in output.split('\n'):
            if not line:
                continue
            parts = line.split()
            name, url, purpose = parts[0], parts[1], parts[2].strip('()')
            
            key = f"{name}-{purpose}"
            if key not in seen:
                seen.add(key)
                url_display = url[:42] + "..." if len(url) > 45 else url
                print(f"{name:<12} {url_display:<45} {purpose}")
        print("="*70)


class GitMultiRepoManager:
    """多仓库管理器"""
    
    @staticmethod
    def push_to_all(message: Optional[str] = None, branch: Optional[str] = None):
        """一键提交并推送至所有远程仓库"""
        # 检查是否在 git 仓库中
        if not Path(".git").exists():
            print("❌ 当前目录不是 Git 仓库")
            return
        
        # 获取当前分支
        if not branch:
            success, branch = GitCommandRunner.git(["branch", "--show-current"])
            if not success:
                print("❌ 无法获取当前分支")
                return
        
        print(f"\n🚀 开始一键多仓库推送 (分支: {branch})")
        print("="*60)
        
        # 1. 检查变更
        success, status = GitCommandRunner.git(["status", "--porcelain"])
        has_changes = bool(status.strip())
        
        if has_changes:
            if not message:
                message = input("💬 请输入提交信息: ").strip()
                if not message:
                    message = f"Update: {datetime.now().strftime('%Y-%m-%d %H:%M')}"
            
            # 添加所有变更
            print("\n📦 添加变更...")
            GitCommandRunner.git(["add", "-A"])
            
            # 提交
            print(f"💾 提交: {message}")
            success, output = GitCommandRunner.git(["commit", "-m", message])
            if not success:
                print(f"❌ 提交失败: {output}")
                return
        else:
            print("ℹ️  暂无变更需要提交")
        
        # 2. 获取所有远程仓库
        success, remotes = GitCommandRunner.git(["remote"])
        if not success or not remotes.strip():
            print("❌ 没有配置远程仓库")
            return
        
        remote_list = [r.strip() for r in remotes.split('\n') if r.strip()]
        
        # 3. 推送到所有仓库
        print(f"\n📤 推送到 {len(remote_list)} 个远程仓库:")
        results = []
        
        for remote in remote_list:
            print(f"\n  → 推送到 {remote}...")
            success, output = GitCommandRunner.git(["push", remote, branch])
            if success:
                print(f"    ✅ 成功")
                results.append((remote, True, ""))
            else:
                print(f"    ❌ 失败: {output[:100]}")
                results.append((remote, False, output))
        
        # 4. 汇总
        print("\n" + "="*60)
        print("📊 推送结果汇总:")
        success_count = sum(1 for _, s, _ in results if s)
        for remote, success, error in results:
            icon = "✅" if success else "❌"
            print(f"  {icon} {remote}")
        print(f"\n总计: {success_count}/{len(results)} 成功")
    
    @staticmethod
    def sync_all_remotes():
        """从所有远程仓库拉取更新"""
        success, remotes = GitCommandRunner.git(["remote"])
        if not success:
            print("❌ 无法获取远程仓库")
            return
        
        remote_list = [r.strip() for r in remotes.split('\n') if r.strip()]
        if not remote_list:
            print("📭 暂无远程仓库")
            return
        
        print(f"\n🔄 从 {len(remote_list)} 个远程仓库拉取更新...")
        
        for remote in remote_list:
            print(f"\n  → 拉取 {remote}...")
            success, output = GitCommandRunner.git(["fetch", remote])
            if success:
                print(f"    ✅ 成功")
            else:
                print(f"    ❌ 失败: {output[:100]}")
    
    @staticmethod
    def mirror_to_all(urls: List[str]):
        """镜像推送到多个 URL（用于多平台托管）"""
        if not Path(".git").exists():
            print("❌ 当前目录不是 Git 仓库")
            return
        
        print(f"\n🪞 镜像推送到 {len(urls)} 个地址:")
        
        for url in urls:
            print(f"\n  → 推送至: {url[:50]}...")
            # 使用 git push --mirror 或分别推送
            success, output = GitCommandRunner.git(["push", "--mirror", url])
            if success:
                print("    ✅ 成功")
            else:
                print(f"    ❌ 失败")


# ==================== 交互式界面 ====================

class InteractiveUI:
    """交互式命令行界面"""
    
    def __init__(self):
        self.config = GitConfigManager()
        self.running = True
    
    def clear(self):
        """清屏"""
        os.system('cls' if os.name == 'nt' else 'clear')
    
    def print_header(self):
        """打印标题"""
        self.clear()
        print("""
   ██████╗ ██╗████████╗    ███╗   ███╗ █████╗ ███████╗████████╗███████╗██████╗ 
  ██╔════╝ ██║╚══██╔══╝    ████╗ ████║██╔══██╗██╔════╝╚══██╔══╝██╔════╝██╔══██╗
  ██║  ███╗██║   ██║       ██╔████╔██║███████║███████╗   ██║   █████╗  ██████╔╝
  ██║   ██║██║   ██║       ██║╚██╔╝██║██╔══██║╚════██║   ██║   ██╔══╝  ██╔══██╗
  ╚██████╔╝██║   ██║       ██║ ╚═╝ ██║██║  ██║███████║   ██║   ███████╗██║  ██║
   ╚═════╝ ╚═╝   ╚═╝       ╚═╝     ╚═╝╚═╝  ╚═╝╚══════╝   ╚═╝   ╚══════╝╚═╝  ╚═╝
                                                                               
        🛠️  交互式 Git 配置管理工具 v{} | 输入 'q' 退出
        """.format(VERSION))
    
    def print_menu(self):
        """打印主菜单"""
        print("""
┌─────────────────────────────────────────────────────────────┐
│  [1] 🆔 身份管理     →  切换/添加/删除 Git 用户名和邮箱       │
│  [2] 📊 版本检测     →  检查 Git 版本及环境状态              │
│  [3] 📡 远程仓库     →  列出/添加/删除远程仓库               │
│  [4] 🚀 批量操作     →  一键提交至多个仓库                   │
│  [5] 🔄 同步工具     →  多仓库拉取/同步                      │
│  [6] 🧹 清理工具     →  清理分支/缓存/大文件                 │
│  [7] 📈 统计信息     →  提交统计/贡献者分析                  │
│  [8] ⚙️  配置管理     →  全局配置/别名设置                   │
│  [9] 🔍 高级工具     →  变基/拣选/二分查找                   │
│  [0] ❓ 帮助文档     →  显示使用说明和示例                   │
└─────────────────────────────────────────────────────────────┘
        """)
    
    def handle_identity(self):
        """身份管理子菜单"""
        while True:
            print("\n" + "="*50)
            print("🆔 身份管理")
            print("="*50)
            print("[1] 查看当前身份和已保存的身份")
            print("[2] 切换到已保存的身份")
            print("[3] 添加新身份")
            print("[4] 删除身份")
            print("[5] 快速切换（临时输入）")
            print("[6] 导入/导出身份配置")
            print("[0] 返回主菜单")
            
            choice = input("\n请选择: ").strip()
            
            if choice == "1":
                # 显示当前
                _, name = GitCommandRunner.git(["config", "--global", "user.name"])
                _, email = GitCommandRunner.git(["config", "--global", "user.email"])
                print(f"\n🟢 当前全局身份: {name} <{email}>")
                
                # 显示本地（如果在仓库中）
                if Path(".git").exists():
                    _, local_name = GitCommandRunner.git(["config", "--local", "user.name"])
                    _, local_email = GitCommandRunner.git(["config", "--local", "user.email"])
                    if local_name:
                        print(f"🟡 当前本地身份: {local_name} <{local_email}>")
                
                self.config.list_identities()
                
            elif choice == "2":
                self.config.list_identities()
                if self.config.identities:
                    idx = input("请输入要切换的身份索引: ").strip()
                    if idx.isdigit():
                        scope = input("作用域 ([g]lobal/[l]ocal): ").strip().lower()
                        scope = "local" if scope.startswith('l') else "global"
                        self.config.switch_identity(int(idx), scope)
                        
            elif choice == "3":
                name = input("姓名: ").strip()
                email = input("邮箱: ").strip()
                desc = input("描述（可选）: ").strip()
                if name and email:
                    self.config.add_identity(name, email, desc)
                    
            elif choice == "4":
                self.config.list_identities()
                idx = input("要删除的索引: ").strip()
                if idx.isdigit():
                    confirm = input("确认删除? (y/n): ").strip().lower()
                    if confirm == 'y':
                        self.config.remove_identity(int(idx))
                        
            elif choice == "5":
                name = input("临时姓名: ").strip()
                email = input("临时邮箱: ").strip()
                scope = input("作用域 ([g]lobal/[l]ocal): ").strip().lower()
                scope_flag = "--local" if scope.startswith('l') else "--global"
                if name and email:
                    GitCommandRunner.git(["config", scope_flag, "user.name", name])
                    GitCommandRunner.git(["config", scope_flag, "user.email", email])
                    print(f"✅ 已临时设置为: {name} <{email}>")
                    
            elif choice == "6":
                print("\n[1] 导出身份到文件")
                print("[2] 从文件导入")
                sub = input("选择: ").strip()
                if sub == "1":
                    path = input("保存路径: ").strip() or "git-identities.json"
                    data = [asdict(i) for i in self.config.identities]
                    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False))
                    print(f"✅ 已导出到 {path}")
                elif sub == "2":
                    path = input("文件路径: ").strip()
                    if Path(path).exists():
                        data = json.loads(Path(path).read_text())
                        for item in data:
                            self.config.add_identity(item['name'], item['email'], item.get('description', ''))
                        
            elif choice == "0":
                break
    
    def handle_version_check(self):
        """版本检测"""
        print("\n" + "="*50)
        print("📊 Git 环境检测")
        print("="*50)
        
        # Git 版本
        print(f"\n{GitFeatureChecker.check_git_version()}")
        
        # 检查 Git LFS
        success, _ = GitCommandRunner.git(["lfs", "version"])
        print(f"\nGit LFS: {'🟢 已安装' if success else '⚪ 未安装'}")
        
        # 检查 Hub（GitHub CLI）
        success, _ = GitCommandRunner.run(["gh", "--version"])
        print(f"GitHub CLI: {'🟢 已安装' if success else '⚪ 未安装'}")
        
        # 检查 GPG
        success, _ = GitCommandRunner.run(["gpg", "--version"])
        print(f"GPG 签名: {'🟢 可用' if success else '⚪ 不可用'}")
        
        # 检查 SSH
        ssh_key = Path.home() / ".ssh" / "id_rsa"
        print(f"SSH 密钥: {'🟢 存在' if ssh_key.exists() else '🔴 不存在'}")
        
        input("\n按回车继续...")
    
    def handle_remotes(self):
        """远程仓库管理"""
        while True:
            print("\n" + "="*50)
            print("📡 远程仓库管理")
            print("="*50)
            print("[1] 列出当前项目远程仓库")
            print("[2] 添加远程仓库")
            print("[3] 删除远程仓库")
            print("[4] 修改远程仓库 URL")
            print("[5] 重命名远程仓库")
            print("[6] 检测远程仓库连接")
            print("[7] 管理预设远程配置")
            print("[8] 应用预设配置到当前项目")
            print("[0] 返回主菜单")
            
            choice = input("\n请选择: ").strip()
            
            if choice == "1":
                GitFeatureChecker.list_remotes_detailed()
                
            elif choice == "2":
                name = input("远程名称 (如 origin/upstream): ").strip()
                url = input("仓库 URL: ").strip()
                if name and url:
                    success, msg = GitCommandRunner.git(["remote", "add", name, url])
                    print(f"{'✅' if success else '❌'} {msg or '已添加'}")
                    
            elif choice == "3":
                GitFeatureChecker.list_remotes_detailed()
                name = input("要删除的远程名称: ").strip()
                if name:
                    confirm = input(f"确认删除 '{name}'? (y/n): ").strip().lower()
                    if confirm == 'y':
                        GitCommandRunner.git(["remote", "remove", name])
                        print("✅ 已删除")
                        
            elif choice == "4":
                GitFeatureChecker.list_remotes_detailed()
                name = input("远程名称: ").strip()
                url = input("新 URL: ").strip()
                if name and url:
                    GitCommandRunner.git(["remote", "set-url", name, url])
                    print("✅ 已更新")
                    
            elif choice == "5":
                old = input("原名称: ").strip()
                new = input("新名称: ").strip()
                if old and new:
                    GitCommandRunner.git(["remote", "rename", old, new])
                    print("✅ 已重命名")
                    
            elif choice == "6":
                GitFeatureChecker.check_remote_versions()
                
            elif choice == "7":
                print("\n预设远程配置管理:")
                print("[1] 查看预设")
                print("[2] 添加预设")
                print("[3] 删除预设")
                sub = input("选择: ").strip()
                if sub == "1":
                    self.config.list_saved_remotes()
                elif sub == "2":
                    name = input("配置名称: ").strip()
                    url = input("URL: ").strip()
                    rtype = input("类型 [https/ssh]: ").strip() or "https"
                    branch = input("默认分支: ").strip() or "main"
                    self.config.add_remote_config(name, url, rtype, branch)
                elif sub == "3":
                    self.config.list_saved_remotes()
                    idx = input("删除索引: ").strip()
                    if idx.isdigit():
                        del self.config.remotes[int(idx)]
                        self.config.save_config()
                        
            elif choice == "8":
                self.config.list_saved_remotes()
                idx = input("要应用的配置索引: ").strip()
                if idx.isdigit():
                    self.config.apply_remote_to_project(int(idx))
                    
            elif choice == "0":
                break
            
            input("\n按回车继续...")
    
    def handle_batch_ops(self):
        """批量操作"""
        print("\n" + "="*50)
        print("🚀 批量推送工具")
        print("="*50)
        print("[1] 一键提交并推送至所有远程")
        print("[2] 仅推送到所有远程（不提交）")
        print("[3] 镜像推送到多平台")
        print("[4] 创建多远程提交模板")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            msg = input("提交信息（留空自动生成）: ").strip() or None
            GitMultiRepoManager.push_to_all(msg)
        elif choice == "2":
            branch = input("分支名（留空使用当前分支）: ").strip() or None
            GitMultiRepoManager.push_to_all(None, branch)
        elif choice == "3":
            print("输入多个 URL，用逗号分隔:")
            urls = input("URLs: ").strip().split(',')
            GitMultiRepoManager.mirror_to_all([u.strip() for u in urls])
        elif choice == "4":
            print("生成多平台推送脚本...")
            script = """#!/bin/bash
# 多平台推送脚本
git push github main
git push gitee main
git push gitlab main
"""
            Path("push-all.sh").write_text(script)
            print("✅ 已生成 push-all.sh")
    
    def handle_sync(self):
        """同步工具"""
        print("\n" + "="*50)
        print("🔄 同步工具")
        print("="*50)
        print("[1] 从所有远程拉取 (fetch)")
        print("[2] 从所有远程拉取并合并 (pull)")
        print("[3] 同步远程分支列表")
        print("[4] 清理已删除的远程分支")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            GitMultiRepoManager.sync_all_remotes()
        elif choice == "2":
            success, remotes = GitCommandRunner.git(["remote"])
            for remote in remotes.split('\n'):
                if remote.strip():
                    print(f"\n拉取 {remote}...")
                    GitCommandRunner.git(["pull", remote.strip()])
        elif choice == "3":
            GitCommandRunner.git(["remote", "update", "--prune"])
            print("✅ 已同步分支列表")
        elif choice == "4":
            GitCommandRunner.git(["fetch", "--prune"])
            print("✅ 已清理无效分支")
    
    def handle_cleanup(self):
        """清理工具"""
        print("\n" + "="*50)
        print("🧹 清理工具")
        print("="*50)
        print("[1] 查看仓库大小")
        print("[2] 清理已合并分支")
        print("[3] 清理 reflog")
        print("[4] 垃圾回收 (gc)")
        print("[5] 查找大文件")
        print("[6] 清理缓存区")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            success, output = GitCommandRunner.run(["du", "-sh", ".git"])
            print(f"Git 目录大小: {output}")
        elif choice == "2":
            # 列出已合并分支
            success, output = GitCommandRunner.git(["branch", "--merged"])
            print("已合并分支:\n", output)
            confirm = input("删除这些分支? (y/n): ").strip().lower()
            if confirm == 'y':
                for branch in output.split('\n'):
                    branch = branch.strip().strip('* ')
                    if branch and branch not in ['main', 'master', 'develop']:
                        GitCommandRunner.git(["branch", "-d", branch])
        elif choice == "3":
            GitCommandRunner.git(["reflog", "expire", "--expire=30.days", "--all"])
            print("✅ 已清理旧 reflog")
        elif choice == "4":
            GitCommandRunner.git(["gc", "--aggressive", "--prune=now"])
            print("✅ 垃圾回收完成")
        elif choice == "5":
            print("查找历史中最大的文件...")
            GitCommandRunner.run(["git", "rev-list", "--objects", "--all"], check=False)
        elif choice == "6":
            GitCommandRunner.git(["reset", "--hard"])
            GitCommandRunner.git(["clean", "-fd"])
            print("✅ 已清理缓存区和工作区")
    
    def handle_stats(self):
        """统计信息"""
        print("\n" + "="*50)
        print("📈 统计信息")
        print("="*50)
        
        print("\n[1] 个人提交统计")
        print("[2] 项目贡献者排名")
        print("[3] 提交时间分布")
        print("[4] 代码行数统计")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            author = input("作者名（留空为当前用户）: ").strip()
            cmd = ["shortlog", "-sn"]
            if author:
                cmd.extend(["--author", author])
            success, output = GitCommandRunner.git(cmd)
            print(output)
        elif choice == "2":
            success, output = GitCommandRunner.git(["shortlog", "-sn", "--all"])
            print("贡献者排名:\n", output)
        elif choice == "3":
            success, output = GitCommandRunner.git(["log", "--format=%ad", "--date=format:%H"])
            hours = {}
            for h in output.split('\n'):
                if h:
                    hours[h] = hours.get(h, 0) + 1
            print("提交时间分布（小时）:")
            for h in sorted(hours.keys()):
                bar = "█" * (hours[h] // 5)
                print(f"  {h}:00 {bar} ({hours[h]})")
        elif choice == "4":
            success, output = GitCommandRunner.run(["git", "ls-files"], check=False)
            total = 0
            for f in output.split('\n')[:50]:  # 限制数量
                if f and Path(f).exists():
                    try:
                        lines = len(Path(f).read_text().split('\n'))
                        total += lines
                    except:
                        pass
            print(f"估算代码总行数: ~{total}")
    
    def handle_config(self):
        """配置管理"""
        print("\n" + "="*50)
        print("⚙️  配置管理")
        print("="*50)
        
        print("[1] 查看所有配置")
        print("[2] 设置编辑器")
        print("[3] 设置差异工具")
        print("[4] 设置别名（推荐: git tool）")
        print("[5] 设置提交模板")
        print("[6] 启用/禁用 GPG 签名")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            success, output = GitCommandRunner.git(["config", "--global", "--list"])
            print(output)
        elif choice == "2":
            editor = input("编辑器（如 vim/code/nano）: ").strip()
            GitCommandRunner.git(["config", "--global", "core.editor", editor])
        elif choice == "3":
            tool = input("差异工具（如 vimdiff/bc3）: ").strip()
            GitCommandRunner.git(["config", "--global", "diff.tool", tool])
        elif choice == "4":
            alias_name = input("别名（默认 tool）: ").strip() or "tool"
            script_path = Path(__file__).absolute()
            GitCommandRunner.git(["config", "--global", f"alias.{alias_name}", f"!python3 {script_path}"])
            print(f"✅ 已设置别名: git {alias_name}")
            print(f"   现在可以直接使用: git {alias_name}")
        elif choice == "5":
            template = input("模板文件路径: ").strip()
            if Path(template).exists():
                GitCommandRunner.git(["config", "--global", "commit.template", str(Path(template).absolute())])
        elif choice == "6":
            enable = input("启用 GPG 签名? (y/n): ").strip().lower() == 'y'
            if enable:
                GitCommandRunner.git(["config", "--global", "commit.gpgsign", "true"])
                key = input("GPG 密钥 ID: ").strip()
                if key:
                    GitCommandRunner.git(["config", "--global", "user.signingkey", key])
            else:
                GitCommandRunner.git(["config", "--global", "commit.gpgsign", "false"])
            print(f"✅ GPG 签名已{'启用' if enable else '禁用'}")
    
    def handle_advanced(self):
        """高级工具"""
        print("\n" + "="*50)
        print("🔍 高级工具")
        print("="*50)
        
        print("[1] 交互式变基 (rebase -i)")
        print("[2] 拣选提交 (cherry-pick)")
        print("[3] 二分查找 (bisect)")
        print("[4] 暂存变更 (stash)")
        print("[5] 工作区补丁")
        print("[6] 子模块管理")
        
        choice = input("\n请选择: ").strip()
        
        if choice == "1":
            base = input("变基起点（如 HEAD~3）: ").strip() or "HEAD~3"
            os.system(f"git rebase -i {base}")
        elif choice == "2":
            commit = input("提交哈希: ").strip()
            if commit:
                GitCommandRunner.git(["cherry-pick", commit])
        elif choice == "3":
            print("启动二分查找...")
            print("标记命令: git bisect good/bad")
            GitCommandRunner.git(["bisect", "start"])
        elif choice == "4":
            print("[1] 暂存 [2] 弹出 [3] 列表")
            sub = input("选择: ").strip()
            if sub == "1":
                msg = input("说明: ").strip()
                cmd = ["stash", "push"]
                if msg:
                    cmd.extend(["-m", msg])
                GitCommandRunner.git(cmd)
            elif sub == "2":
                GitCommandRunner.git(["stash", "pop"])
            elif sub == "3":
                success, output = GitCommandRunner.git(["stash", "list"])
                print(output)
        elif choice == "5":
            success, output = GitCommandRunner.git(["diff"])
            print(output[:1000] if len(output) > 1000 else output)
        elif choice == "6":
            success, output = GitCommandRunner.git(["submodule", "status"])
            print("子模块状态:\n", output or "无子模块")
    
    def show_help(self):
        """显示帮助"""
        print("""
📖 Git Master 使用指南

快速开始:
  1. 直接运行: python git-master.py
  2. 设置别名后: git tool

常用工作流:
  1. 首次使用 → 选择 [6] 设置别名，然后配置身份
  2. 日常开发 → 使用 [4] 一键提交到多个平台
  3. 多账号切换 → 使用 [1] 快速切换工作/个人身份

多平台推送配置示例:
  1. 在 [3] 中添加 github/gitee/gitlab 远程仓库
  2. 使用 [4] 一键提交，自动推送到所有平台

配置文件位置: ~/.git-master-config.json

项目地址: 将脚本放在项目根目录即可使用
        """)
        input("\n按回车继续...")
    
    def run(self):
        """主循环"""
        while self.running:
            self.print_header()
            self.print_menu()
            
            choice = input("请输入选项: ").strip().lower()
            
            if choice in ['q', 'quit', 'exit']:
                print("👋 再见!")
                break
            
            actions = {
                '1': self.handle_identity,
                '2': self.handle_version_check,
                '3': self.handle_remotes,
                '4': self.handle_batch_ops,
                '5': self.handle_sync,
                '6': self.handle_cleanup,
                '7': self.handle_stats,
                '8': self.handle_config,
                '9': self.handle_advanced,
                '0': self.show_help,
            }
            
            if choice in actions:
                try:
                    actions[choice]()
                except Exception as e:
                    print(f"❌ 错误: {e}")
                if choice != '0':
                    input("\n按回车返回主菜单...")
            else:
                print("❌ 无效选项")
                input("按回车继续...")


# ==================== 快捷命令模式 ====================

def quick_switch_identity():
    """快速切换身份（命令行模式）"""
    config = GitConfigManager()
    
    if len(sys.argv) < 3:
        print("用法: python git-master.py switch <索引>")
        config.list_identities()
        return
    
    try:
        idx = int(sys.argv[2])
        scope = sys.argv[3] if len(sys.argv) > 3 else "global"
        config.switch_identity(idx, scope)
    except ValueError:
        print("❌ 索引必须是数字")


def quick_push():
    """快速推送"""
    msg = sys.argv[2] if len(sys.argv) > 2 else None
    GitMultiRepoManager.push_to_all(msg)


# ==================== 入口 ====================

if __name__ == "__main__":
    # 检查是否有子命令
    if len(sys.argv) > 1:
        cmd = sys.argv[1]
        if cmd == "switch":
            quick_switch_identity()
        elif cmd == "push":
            quick_push()
        elif cmd == "version":
            print(f"Git Master v{VERSION}")
        else:
            print(f"未知命令: {cmd}")
            print("可用命令: switch, push, version")
    else:
        # 启动交互式界面
        app = InteractiveUI()
        app.run()