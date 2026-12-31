package main

import (
	"bufio"
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"golang.org/x/term"
)

func runCLI(args []string) int {
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, "usage: cubby user add|edit|delete|reset-password ...")
		return 2
	}
	switch args[0] {
	case "user":
		return runUserCLI(args[1:])
	case "help", "-h", "--help":
		fmt.Fprintln(os.Stderr, "usage: cubby [user add|user edit|user delete|user reset-password]")
		return 0
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q\n", args[0])
		return 2
	}
}

func runUserCLI(args []string) int {
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, "usage: cubby user add --username NAME [--admin] [--display-name NAME] [--password-file PATH]")
		fmt.Fprintln(os.Stderr, "       cubby user edit --username NAME [--display-name NAME] [--role admin|member] [--admin|--member]")
		fmt.Fprintln(os.Stderr, "       cubby user delete --username NAME [--yes]")
		fmt.Fprintln(os.Stderr, "       cubby user reset-password --username NAME [--password-file PATH]")
		return 2
	}
	switch args[0] {
	case "add":
		return userAdd(args[1:])
	case "edit":
		return userEdit(args[1:])
	case "delete":
		return userDelete(args[1:])
	case "reset-password":
		return userResetPassword(args[1:])
	default:
		fmt.Fprintf(os.Stderr, "unknown user command %q\n", args[0])
		return 2
	}
}

func userAdd(args []string) int {
	fs := flag.NewFlagSet("user add", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	username := fs.String("username", "", "username")
	display := fs.String("display-name", "", "display name")
	admin := fs.Bool("admin", false, "create an admin user")
	passwordFile := fs.String("password-file", "", "read the password from this file, or - for stdin")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	name, err := normalizeUsername(*username)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 2
	}
	role := roleMember
	if *admin {
		role = roleAdmin
	}
	shown, err := normalizeDisplayName(*display, name)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 2
	}
	password, err := readPassword(*passwordFile, true)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	store, cleanup, err := openCLIStore()
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	defer cleanup()
	hash, err := hashPassword(password)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	id, err := newID()
	if err != nil {
		fmt.Fprintln(os.Stderr, "could not create user")
		return 1
	}
	now := time.Now().UTC()
	_, err = store.CreateUser(context.Background(), User{
		ID:           id,
		Username:     name,
		DisplayName:  shown,
		PasswordHash: hash,
		Role:         role,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err == errUsernameTaken {
		fmt.Fprintln(os.Stderr, "username is already taken")
		return 1
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "could not create user")
		return 1
	}
	fmt.Printf("created %s user %s\n", role, name)
	return 0
}

func userResetPassword(args []string) int {
	fs := flag.NewFlagSet("user reset-password", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	username := fs.String("username", "", "username")
	passwordFile := fs.String("password-file", "", "read the password from this file, or - for stdin")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	name, err := normalizeUsername(*username)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 2
	}
	password, err := readPassword(*passwordFile, true)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	store, cleanup, err := openCLIStore()
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	defer cleanup()
	user, err := activeUserByUsername(store, name)
	if err == errNotFound {
		fmt.Fprintln(os.Stderr, "user not found")
		return 1
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "could not reset password")
		return 1
	}
	hash, err := hashPassword(password)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	user.PasswordHash = hash
	user.UpdatedAt = time.Now().UTC()
	if _, err := store.UpdateUser(context.Background(), user); err != nil {
		fmt.Fprintln(os.Stderr, "could not reset password")
		return 1
	}
	_ = store.RevokeUserSessions(context.Background(), user.ID)
	fmt.Printf("password reset for %s\n", user.Username)
	return 0
}

func userEdit(args []string) int {
	fs := flag.NewFlagSet("user edit", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	username := fs.String("username", "", "username")
	display := fs.String("display-name", "", "display name")
	roleFlag := fs.String("role", "", "admin or member")
	admin := fs.Bool("admin", false, "make the user an admin")
	member := fs.Bool("member", false, "make the user a member")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	name, err := normalizeUsername(*username)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 2
	}
	if *admin && *member {
		fmt.Fprintln(os.Stderr, "choose either --admin or --member")
		return 2
	}
	role := strings.TrimSpace(*roleFlag)
	if *admin {
		role = roleAdmin
	}
	if *member {
		role = roleMember
	}
	if *display == "" && role == "" {
		fmt.Fprintln(os.Stderr, "nothing to change; pass --display-name and/or --role")
		return 2
	}
	store, cleanup, err := openCLIStore()
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	defer cleanup()
	user, err := activeUserByUsername(store, name)
	if err == errNotFound {
		fmt.Fprintln(os.Stderr, "user not found")
		return 1
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "could not edit user")
		return 1
	}
	if *display != "" {
		shown, err := normalizeDisplayName(*display, user.Username)
		if err != nil {
			fmt.Fprintln(os.Stderr, err.Error())
			return 2
		}
		user.DisplayName = shown
	}
	if role != "" {
		next, err := normalizeRole(role)
		if err != nil {
			fmt.Fprintln(os.Stderr, err.Error())
			return 2
		}
		if user.Role == roleAdmin && next != roleAdmin {
			n, err := store.CountActiveAdmins(context.Background())
			if err != nil {
				fmt.Fprintln(os.Stderr, "could not edit user")
				return 1
			}
			if n <= 1 {
				fmt.Fprintln(os.Stderr, "cannot delete or demote the last admin")
				return 1
			}
		}
		user.Role = next
	}
	user.UpdatedAt = time.Now().UTC()
	if _, err := store.UpdateUser(context.Background(), user); err != nil {
		fmt.Fprintln(os.Stderr, "could not edit user")
		return 1
	}
	fmt.Printf("updated user %s\n", user.Username)
	return 0
}

func userDelete(args []string) int {
	fs := flag.NewFlagSet("user delete", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	username := fs.String("username", "", "username")
	yes := fs.Bool("yes", false, "skip the confirmation prompt")
	if err := fs.Parse(args); err != nil {
		return 2
	}
	name, err := normalizeUsername(*username)
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 2
	}
	store, cleanup, err := openCLIStore()
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		return 1
	}
	defer cleanup()
	user, err := activeUserByUsername(store, name)
	if err == errNotFound {
		fmt.Fprintln(os.Stderr, "user not found")
		return 1
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "could not delete user")
		return 1
	}
	if user.Role == roleAdmin && !user.Disabled {
		n, err := store.CountActiveAdmins(context.Background())
		if err != nil {
			fmt.Fprintln(os.Stderr, "could not delete user")
			return 1
		}
		if n <= 1 {
			fmt.Fprintln(os.Stderr, "cannot delete or demote the last admin")
			return 1
		}
	}
	if !*yes {
		if !term.IsTerminal(int(os.Stdin.Fd())) {
			fmt.Fprintln(os.Stderr, "refusing to delete without --yes")
			return 1
		}
		fmt.Fprintf(os.Stderr, "Delete user %s? Items and history keep this name. Type the username to confirm: ", user.Username)
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && len(strings.TrimSpace(line)) == 0 {
			fmt.Fprintln(os.Stderr, "delete cancelled")
			return 1
		}
		if strings.TrimSpace(line) != user.Username {
			fmt.Fprintln(os.Stderr, "delete cancelled")
			return 1
		}
	}
	user.Disabled = true
	user.UpdatedAt = time.Now().UTC()
	if _, err := store.UpdateUser(context.Background(), user); err != nil {
		fmt.Fprintln(os.Stderr, "could not delete user")
		return 1
	}
	_ = store.RevokeUserSessions(context.Background(), user.ID)
	fmt.Printf("deleted user %s\n", user.Username)
	return 0
}

func activeUserByUsername(store Store, username string) (User, error) {
	user, err := store.UserByUsername(context.Background(), username)
	if err != nil {
		return User{}, err
	}
	if user.Disabled {
		return User{}, errNotFound
	}
	return user, nil
}

func openCLIStore() (Store, func(), error) {
	cfg, err := configFromEnv()
	if err != nil {
		return nil, func() {}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := connect(ctx, cfg.DatabaseURL, 8, 2*time.Second)
	if err != nil {
		return nil, func() {}, err
	}
	if err := Apply(context.Background(), pool); err != nil {
		pool.Close()
		return nil, func() {}, err
	}
	return NewPostgresStore(pool), pool.Close, nil
}

func readPassword(passwordFile string, confirm bool) (string, error) {
	if passwordFile != "" {
		var r io.Reader
		if passwordFile == "-" {
			r = os.Stdin
		} else {
			f, err := os.Open(passwordFile)
			if err != nil {
				return "", fmt.Errorf("could not read password file")
			}
			defer f.Close()
			r = f
		}
		return readPasswordLine(r)
	}
	if term.IsTerminal(int(os.Stdin.Fd())) {
		fmt.Fprint(os.Stderr, "Password: ")
		first, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Fprintln(os.Stderr)
		if err != nil {
			return "", fmt.Errorf("could not read password")
		}
		password := strings.TrimRight(string(first), "\r\n")
		if confirm {
			fmt.Fprint(os.Stderr, "Confirm password: ")
			second, err := term.ReadPassword(int(os.Stdin.Fd()))
			fmt.Fprintln(os.Stderr)
			if err != nil {
				return "", fmt.Errorf("could not read password")
			}
			if string(second) != password && strings.TrimRight(string(second), "\r\n") != password {
				return "", fmt.Errorf("passwords do not match")
			}
		}
		if err := validatePassword(password); err != nil {
			return "", err
		}
		return password, nil
	}
	return readPasswordLine(os.Stdin)
}

func readPasswordLine(r io.Reader) (string, error) {
	scanner := bufio.NewScanner(r)
	if !scanner.Scan() {
		if err := scanner.Err(); err != nil {
			return "", fmt.Errorf("could not read password")
		}
		return "", fmt.Errorf("password is required")
	}
	password := strings.TrimRight(scanner.Text(), "\r\n")
	if err := validatePassword(password); err != nil {
		return "", err
	}
	return password, nil
}
